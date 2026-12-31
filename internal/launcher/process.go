package launcher

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

func (m *serviceManager) stopManagedProcess(id string) error {
	m.mu.Lock()
	process, running := m.processes[id]
	if !running {
		m.mu.Unlock()
		return nil
	}
	process.stopping = true
	m.lastStatus[id] = "stopping"
	m.mu.Unlock()
	m.emitState(id)
	if process.phase == "building" {
		m.appendLog(id, "system", "正在取消构建…")
	} else {
		m.appendLog(id, "system", "正在停止服务…")
	}

	pid := process.cmd.Process.Pid
	if err := syscall.Kill(-pid, syscall.SIGTERM); err != nil && !errors.Is(err, syscall.ESRCH) {
		m.restoreRunningState(id, process, err)
		return fmt.Errorf("发送停止信号失败：%w", err)
	}

	timer := time.NewTimer(m.stopTimeout)
	defer timer.Stop()
	ticker := time.NewTicker(40 * time.Millisecond)
	defer ticker.Stop()
	done := process.done
	for processGroupExists(pid) {
		select {
		case <-done:
			done = nil
		case <-ticker.C:
		case <-timer.C:
			if err := syscall.Kill(-pid, syscall.SIGKILL); err != nil && !errors.Is(err, syscall.ESRCH) {
				return fmt.Errorf("强制停止失败：%w", err)
			}
			if done != nil {
				<-done
			}
			m.finalizeStoppedProcess(id, process)
			return nil
		}
	}
	if done != nil {
		<-done
	}
	m.finalizeStoppedProcess(id, process)
	return nil
}

// restartSingleService stops the process managed by LAL and starts it again. A
// stopped service is started directly; services in a transition state must
// finish that transition before another lifecycle operation is allowed.
func (m *serviceManager) restartSingleService(id string) error {
	m.mu.RLock()
	service, ok := m.serviceByIDLocked(id)
	status := m.lastStatus[id]
	_, running := m.processes[id]
	m.mu.RUnlock()
	if !ok {
		return fmt.Errorf("服务不存在")
	}
	if status == "building" || status == "starting" || status == "stopping" {
		return fmt.Errorf("服务正在%s，请稍后再试", map[string]string{"building": "构建", "starting": "启动", "stopping": "停止"}[status])
	}
	if !isDirectory(service.Directory) {
		return fmt.Errorf("项目目录不存在：%s", service.Directory)
	}
	if running {
		if err := m.stopManagedProcess(id); err != nil {
			return err
		}
	}
	return m.startManagedService(id, false)
}

// clearSingleCache runs the configured cache-cleanup command in the project
// directory. A running service is restarted after cleanup so that Next.js
// rebuilds from the fresh cache state.
func (m *serviceManager) clearSingleCache(id string) error {
	service, err := m.serviceByID(id)
	if err != nil {
		return err
	}
	if !isDirectory(service.Directory) {
		return fmt.Errorf("项目目录不存在：%s", service.Directory)
	}

	m.mu.RLock()
	status := m.lastStatus[id]
	_, running := m.processes[id]
	m.mu.RUnlock()
	if status == "building" || status == "starting" || status == "stopping" {
		return fmt.Errorf("服务正在%s，请稍后再试", map[string]string{"building": "构建", "starting": "启动", "stopping": "停止"}[status])
	}
	service.CleanCommand = normalizeCleanCommand(service.CleanCommand)
	if running {
		if err := m.stopManagedProcess(id); err != nil {
			return err
		}
	}

	output, err := m.runCleanupCommand(service)
	if err != nil {
		if strings.TrimSpace(output) != "" {
			m.appendLog(id, "system", output)
		}
		return fmt.Errorf("执行缓存清理脚本失败：%w", err)
	}
	if strings.TrimSpace(output) != "" {
		m.appendLog(id, "system", output)
	}
	m.appendLog(id, "system", fmt.Sprintf("已执行缓存清理：%s", cleanupLabel(service)))

	if running {
		if err := m.startManagedService(id, false); err != nil {
			return fmt.Errorf("缓存已清除，但服务重启失败：%w", err)
		}
	}
	return nil
}

func cleanupLabel(service Service) string {
	if len(service.CleanPaths) > 0 {
		return strings.Join(service.CleanPaths, ", ")
	}
	return service.CleanCommand
}

func (m *serviceManager) runCleanupCommand(service Service) (string, error) {
	if len(service.CleanPaths) > 0 {
		return m.removeCleanPaths(service)
	}
	m.mu.RLock()
	shell := m.commandShell
	args := append([]string(nil), m.commandArgs...)
	timeout := m.cleanupTimeout
	m.mu.RUnlock()
	args = append(args, service.CleanCommand)
	cmd := exec.Command(shell, args...)
	cmd.Dir = service.Directory
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	var output bytes.Buffer
	cmd.Stdout, cmd.Stderr = &output, &output
	done := make(chan cleanupResult, 1)
	if err := cmd.Start(); err != nil {
		return "", err
	}
	go func() {
		err := cmd.Wait()
		done <- cleanupResult{output: strings.TrimSpace(output.String()), err: err}
	}()
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case result := <-done:
		return result.output, result.err
	case <-timer.C:
		_ = syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		result := <-done
		return result.output, fmt.Errorf("缓存清理超时（超过 %s）：%w", timeout, result.err)
	}
}

type cleanupResult struct {
	output string
	err    error
}

func (m *serviceManager) removeCleanPaths(service Service) (string, error) {
	root, err := filepath.EvalSymlinks(service.Directory)
	if err != nil {
		return "", fmt.Errorf("项目目录不可解析：%w", err)
	}
	for _, relative := range service.CleanPaths {
		path, err := safeCleanupPath(root, relative)
		if err != nil {
			return "", fmt.Errorf("缓存路径无效：%s", relative)
		}
		if err := os.RemoveAll(path); err != nil {
			return "", fmt.Errorf("删除缓存路径失败 %s：%w", relative, err)
		}
	}
	return "已删除缓存路径：" + strings.Join(service.CleanPaths, ", "), nil
}

func safeCleanupPath(root, relative string) (string, error) {
	clean, err := normalizeRelativePaths([]string{relative})
	if err != nil || len(clean) != 1 {
		return "", fmt.Errorf("invalid relative path")
	}
	candidate := filepath.Join(root, clean[0])
	parent := filepath.Dir(candidate)
	for {
		resolved, evalErr := filepath.EvalSymlinks(parent)
		if evalErr == nil {
			if !pathWithin(root, resolved) {
				return "", fmt.Errorf("path escapes project root")
			}
			return candidate, nil
		}
		next := filepath.Dir(parent)
		if next == parent {
			return "", evalErr
		}
		parent = next
	}
}
