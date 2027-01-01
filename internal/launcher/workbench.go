package launcher

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"os/exec"
	"strings"
	"time"
)

// Explicit user action only. Use the same shell and directory as the launcher.
func (m *serviceManager) InspectRuntime(id string) (string, error) {
	s, err := m.serviceByID(id)
	if err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	const probe = `
 for tool in mise node npm go python; do
   pathToTool=$(command -v "$tool") || { echo "$tool · 未找到"; continue; }
   case "$tool" in
     go) v=$(GOTOOLCHAIN=local go version);;
     *) v=$("$tool" --version);;
   esac
   echo "$tool  ${v:-检查失败}  $pathToTool"
 done
 if command -v mise >/dev/null; then
   echo "mise · 当前目录"
   mise current | grep -E "^(node|go|python) "
 fi
 [[ -x .venv/bin/python ]] && .venv/bin/python -V && echo "$PWD/.venv/bin/python"
 true`
	args := append(append([]string{}, m.commandArgs...), probe)
	cmd := exec.CommandContext(ctx, m.commandShell, args...)
	cmd.Dir = s.Directory
	cmd.WaitDelay = time.Second
	out, err := cmd.Output()
	if err != nil {
		return "", fmt.Errorf("环境检查失败：%w", err)
	}
	return redactLog(strings.TrimSpace(string(out))), nil
}

func (m *serviceManager) SetHTTPCheck(id string, pid int, enable bool) error {
	s, err := m.serviceByID(id)
	if err != nil {
		return err
	}
	if enable {
		if _, err := localURL(s.URL); err != nil {
			return err
		}
	}
	m.mu.Lock()
	p := m.processes[id]
	if p == nil || p.cmd.Process.Pid != pid || p.stopping {
		m.mu.Unlock()
		return fmt.Errorf("进程已变化，请刷新")
	}
	p.httpCheck = enable
	m.health[id] = "checking"
	m.healthInfo[id] = "检查中"
	m.mu.Unlock()
	m.emitState(id)
	return nil
}

func localURL(address string) (*url.URL, error) {
	u, err := url.Parse(address)
	if err != nil || u.User != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return nil, fmt.Errorf("请配置本地 HTTP 地址")
	}
	switch u.Hostname() {
	case "localhost", "127.0.0.1", "::1":
	default:
		return nil, fmt.Errorf("仅支持本机回环地址")
	}
	return u, nil
}

func probeHTTP(address string) (string, error) {
	u, err := localURL(address)
	if err != nil {
		return "", err
	}
	transport := &http.Transport{DisableKeepAlives: true}
	client := http.Client{Transport: transport, Timeout: 2 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Get(u.String())
	if err != nil {
		return "", fmt.Errorf("HTTP 连接失败或超时")
	}
	res.Body.Close()
	if res.StatusCode/100 != 2 {
		return "", fmt.Errorf("HTTP %d", res.StatusCode)
	}
	return res.Status, nil
}
