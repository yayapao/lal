package launcher

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"
)

func TestServiceIconVersionTracksFileChanges(t *testing.T) {
	app := testApp(t)
	projectDir := t.TempDir()
	logoPath := filepath.Join(projectDir, "public", "logo.png")
	if err := os.MkdirAll(filepath.Dir(logoPath), 0o755); err != nil {
		t.Fatalf("create public directory: %v", err)
	}
	writeLogo := func(data string, modified time.Time) {
		t.Helper()
		if err := os.WriteFile(logoPath, []byte(data), 0o600); err != nil {
			t.Fatalf("write logo: %v", err)
		}
		if err := os.Chtimes(logoPath, modified, modified); err != nil {
			t.Fatalf("set logo modification time: %v", err)
		}
	}
	modified := time.Unix(1700000000, 0)
	writeLogo("old", modified)
	service, err := app.CreateService(ServiceInput{Name: "Logo app", Directory: projectDir, Command: "exit 0"})
	if err != nil {
		t.Fatalf("create service: %v", err)
	}
	if service.IconVersion == "" {
		t.Fatal("expected a file version for the project logo")
	}
	if unchanged := app.GetAppState().Services[0]; unchanged.IconVersion != service.IconVersion {
		t.Fatal("unchanged logo should retain its version")
	}

	modified = modified.Add(time.Second)
	writeLogo("new", modified)
	updated := app.GetAppState().Services[0]
	if updated.IconPath != service.IconPath || updated.IconVersion == service.IconVersion {
		t.Fatal("replacing a same-size logo should change its version without changing its path")
	}
	iconURL, err := app.GetServiceIcon(service.ID)
	if err != nil || iconURL != "data:image/png;base64,"+base64.StdEncoding.EncodeToString([]byte("new")) {
		t.Fatalf("expected updated logo bytes, got %q, error: %v", iconURL, err)
	}
}

func TestGodotDeclaredIconAndSafeFallback(t *testing.T) {
	app := testApp(t)
	projectDir := t.TempDir()
	icon := filepath.Join(projectDir, "assets", "app", "icon-512.png")
	write := func(path, text string) {
		t.Helper()
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write(icon, "game-icon")
	write(filepath.Join(projectDir, "public", "logo.png"), "web-logo")
	manifest := filepath.Join(projectDir, "project.godot")
	write(manifest, "[application]\nconfig/icon=\"res://assets/app/icon-512.png\"\n")
	service, err := app.CreateService(ServiceInput{Name: "Game", Module: moduleGame, Directory: projectDir, Command: "godot --path ."})
	if err != nil {
		t.Fatal(err)
	}
	if service.IconPath != icon || service.IconVersion == "" {
		t.Fatalf("declared game icon not detected: %#v", service)
	}
	url, err := app.GetServiceIcon(service.ID)
	if err != nil || url != "data:image/png;base64,"+base64.StdEncoding.EncodeToString([]byte("game-icon")) {
		t.Fatalf("game icon not returned: %s %v", url, err)
	}
	out := filepath.Join(t.TempDir(), "outside.png")
	write(out, "private")
	if err := os.Symlink(out, filepath.Join(projectDir, "escape.png")); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"res://../outside.png", "res://escape.png", "res://missing.png", "https://example.com/icon.png"} {
		write(manifest, "[application]\nconfig/icon="+strconv.Quote(path)+"\n")
		if got := detectServiceIcon(projectDir); got != filepath.Join(projectDir, "public", "logo.png") {
			t.Fatalf("unsafe or missing icon should use logo fallback: %s", got)
		}
	}
	write(manifest, "[application]\nconfig/icon=\"res://assets/app/icon-512.png\"\n")
	if err := os.Truncate(icon, maxIconFileBytes+1); err != nil {
		t.Fatal(err)
	}
	if got := detectServiceIcon(projectDir); got != filepath.Join(projectDir, "public", "logo.png") {
		t.Fatalf("oversized game icon should use fallback: %s", got)
	}
}

func TestCommonGameIconLocations(t *testing.T) {
	for _, path := range []string{"icon.svg", "assets/app/icon-512.png", "assets/logo.webp", "Assets/Icon.PNG", "public/favicon.ico"} {
		t.Run(path, func(t *testing.T) {
			directory := t.TempDir()
			icon := filepath.Join(directory, filepath.FromSlash(path))
			if err := os.MkdirAll(filepath.Dir(icon), 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(icon, []byte("icon"), 0o600); err != nil {
				t.Fatal(err)
			}
			got := detectServiceIcon(directory)
			expectedInfo, _ := os.Stat(icon)
			actualInfo, err := os.Stat(got)
			if err != nil || !os.SameFile(expectedInfo, actualInfo) {
				t.Fatalf("icon = %s, want %s", got, icon)
			}
		})
	}
}
