package launcher

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestClearNextCacheRemovesDirectoryAndRestartsRunningService(t *testing.T) {
	app := testApp(t)
	projectDir := t.TempDir()
	nextDir := filepath.Join(projectDir, ".next")
	cacheDir := filepath.Join(nextDir, "cache")
	if err := os.MkdirAll(cacheDir, 0o755); err != nil {
		t.Fatalf("create cache: %v", err)
	}
	if err := os.WriteFile(filepath.Join(cacheDir, "stale"), []byte("stale"), 0o600); err != nil {
		t.Fatalf("write cache: %v", err)
	}
	service, err := app.CreateService(ServiceInput{
		Name:      "Next app",
		Directory: projectDir,
		Command:   "trap 'exit 0' TERM; while :; do sleep 1; done",
	})
	if err != nil {
		t.Fatalf("create service: %v", err)
	}
	if err := app.StartService(service.ID); err != nil {
		t.Fatalf("start service: %v", err)
	}
	firstPID := serviceState(t, app, service.ID).PID

	if err := app.ClearNextCache(service.ID); err != nil {
		t.Fatalf("clear Next.js cache: %v", err)
	}
	if _, err := os.Stat(cacheDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf(".next/cache still exists after cleanup: %v", err)
	}
	if _, err := os.Stat(nextDir); err != nil {
		t.Fatalf(".next development directory was removed: %v", err)
	}
	waitFor(t, time.Second, func() bool {
		state := serviceState(t, app, service.ID)
		return state.Status == "running" && state.PID != 0 && state.PID != firstPID
	})
}

func TestClearNextCacheWorksForStoppedService(t *testing.T) {
	app := testApp(t)
	projectDir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(projectDir, ".next", "cache"), 0o755); err != nil {
		t.Fatalf("create cache: %v", err)
	}
	service, err := app.CreateService(ServiceInput{Name: "Stopped Next", Directory: projectDir, Command: "exit 0"})
	if err != nil {
		t.Fatalf("create service: %v", err)
	}
	if err := app.ClearNextCache(service.ID); err != nil {
		t.Fatalf("clear Next.js cache: %v", err)
	}
	if _, err := os.Stat(filepath.Join(projectDir, ".next", "cache")); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf(".next/cache still exists after cleanup: %v", err)
	}
	if state := serviceState(t, app, service.ID); state.Status != "stopped" {
		t.Fatalf("stopped service changed state: %#v", state)
	}
}

func TestClearNextCacheRunsCustomCommandInProjectDirectory(t *testing.T) {
	app := testApp(t)
	projectDir := t.TempDir()
	for _, directory := range []string{".next", "build/cache", "keep"} {
		if err := os.MkdirAll(filepath.Join(projectDir, directory), 0o755); err != nil {
			t.Fatalf("create %s: %v", directory, err)
		}
	}
	service, err := app.CreateService(ServiceInput{
		Name:         "Custom cache",
		Directory:    projectDir,
		Command:      "exit 0",
		CleanCommand: "rm -rf .next build/cache",
	})
	if err != nil {
		t.Fatalf("create service: %v", err)
	}
	if err := app.ClearNextCache(service.ID); err != nil {
		t.Fatalf("clear custom cache: %v", err)
	}
	for _, directory := range []string{".next", "build/cache"} {
		if _, err := os.Stat(filepath.Join(projectDir, directory)); !errors.Is(err, os.ErrNotExist) {
			t.Fatalf("custom cache %s still exists: %v", directory, err)
		}
	}
	if _, err := os.Stat(filepath.Join(projectDir, "keep")); err != nil {
		t.Fatalf("unlisted directory was removed: %v", err)
	}
}

func TestClearNextCacheUsesSafePathsAndOnlyRestartsSelectedTargets(t *testing.T) {
	app := testApp(t)
	projectDir := t.TempDir()
	cacheDir := filepath.Join(projectDir, "apps", "platform", ".next", "cache")
	lockPath := filepath.Join(projectDir, "apps", "platform", ".next", "dev", "lock")
	if err := os.MkdirAll(filepath.Dir(lockPath), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(cacheDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(cacheDir, "stale"), []byte("stale"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(lockPath, []byte("active"), 0o600); err != nil {
		t.Fatal(err)
	}
	project, err := app.CreateService(ServiceInput{
		Name: "ViewAI", Directory: projectDir, CleanPaths: []string{"apps/platform/.next/cache"}, CleanTargets: []string{"platform"},
		LaunchTargets: []LaunchTarget{
			{ID: "platform", Name: "Platform", Command: "trap 'exit 0' TERM; while :; do sleep 1; done", Default: true},
			{ID: "ppt", Name: "PPT", Command: "trap 'exit 0' TERM; while :; do sleep 1; done", Default: true},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := app.StartService(project.ID); err != nil {
		t.Fatal(err)
	}
	before := serviceState(t, app, project.ID).TargetViews
	var platformPID, pptPID int
	for _, target := range before {
		if target.ID == project.ID+"::platform" {
			platformPID = target.PID
		}
		if target.ID == project.ID+"::ppt" {
			pptPID = target.PID
		}
	}
	if platformPID == 0 || pptPID == 0 {
		t.Fatalf("targets did not start: %+v", before)
	}
	if err := app.ClearNextCache(project.ID); err != nil {
		t.Fatal(err)
	}
	waitFor(t, time.Second, func() bool {
		view := serviceState(t, app, project.ID)
		for _, target := range view.TargetViews {
			if target.ID == project.ID+"::platform" {
				return target.Status == "running" && target.PID != 0 && target.PID != platformPID
			}
		}
		return false
	})
	view := serviceState(t, app, project.ID)
	for _, target := range view.TargetViews {
		if target.ID == project.ID+"::ppt" && target.PID != pptPID {
			t.Fatalf("unselected sibling was restarted: %+v", target)
		}
	}
	if _, err := os.Stat(cacheDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("safe cache path still exists: %v", err)
	}
	if _, err := os.Stat(lockPath); err != nil {
		t.Fatalf("development lock was removed: %v", err)
	}
	reloaded := newAppWithConfigPath(app.configPath)
	if len(reloaded.services) != 1 || len(reloaded.services[0].CleanPaths) != 1 || len(reloaded.services[0].CleanTargets) != 1 {
		t.Fatalf("cleanup policy was not persisted: %+v", reloaded.services)
	}
}

func TestCleanupRejectsPathsOutsideProjectAndTimesOut(t *testing.T) {
	app := testApp(t)
	if _, err := app.CreateService(ServiceInput{Name: "Unsafe", Directory: t.TempDir(), Command: "true", CleanPaths: []string{"../outside"}}); err == nil {
		t.Fatal("accepted a cache path outside the project")
	}
	projectDir := t.TempDir()
	outside := t.TempDir()
	if err := os.Symlink(outside, filepath.Join(projectDir, "link")); err != nil {
		t.Fatal(err)
	}
	service, err := app.CreateService(ServiceInput{Name: "Symlink escape", Directory: projectDir, Command: "true", CleanPaths: []string{"link/cache"}})
	if err != nil {
		t.Fatal(err)
	}
	if err := app.ClearNextCache(service.ID); err == nil {
		t.Fatal("accepted a cache path through an external symlink")
	}
	app.cleanupTimeout = 20 * time.Millisecond
	service, err = app.CreateService(ServiceInput{Name: "Slow cleanup", Directory: t.TempDir(), Command: "true", CleanCommand: "sleep 1"})
	if err != nil {
		t.Fatal(err)
	}
	if err := app.ClearNextCache(service.ID); err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatalf("unexpected cleanup timeout result: %v", err)
	}
}
