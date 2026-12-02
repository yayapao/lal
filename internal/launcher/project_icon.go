package launcher

import (
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
)

var serviceIconExtensions = []string{".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".avif", ".ico"}

func detectServiceIcon(directory string) string {
	if icon := godotProjectIcon(directory); icon != "" {
		return icon
	}
	for _, candidate := range []struct {
		folder string
		names  []string
	}{
		{"public", []string{"logo", "icon", "favicon"}},
		{".", []string{"logo", "icon"}},
		{"assets/app", []string{"logo", "icon-512", "icon"}},
		{"assets", []string{"logo", "icon"}},
		{"Assets", []string{"logo", "icon"}},
	} {
		if icon := namedProjectIcon(directory, candidate.folder, candidate.names); icon != "" {
			return icon
		}
	}
	return ""
}

func godotProjectIcon(directory string) string {
	text := readDetectionText(filepath.Join(directory, "project.godot"))
	application := false
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "[") {
			application = line == "[application]"
			continue
		}
		if !application {
			continue
		}
		key, value, found := strings.Cut(line, "=")
		if !found || strings.TrimSpace(key) != "config/icon" {
			continue
		}
		path, err := strconv.Unquote(strings.TrimSpace(value))
		if err != nil || !strings.HasPrefix(path, "res://") {
			return ""
		}
		return projectIconFile(directory, strings.TrimPrefix(path, "res://"))
	}
	return ""
}

func namedProjectIcon(directory, folder string, names []string) string {
	entries, err := os.ReadDir(filepath.Join(directory, folder))
	if err != nil {
		return ""
	}
	files := map[string]string{}
	for _, entry := range entries {
		if entry.Type().IsRegular() {
			files[strings.ToLower(entry.Name())] = entry.Name()
		}
	}
	for _, name := range names {
		for _, extension := range serviceIconExtensions {
			if file := files[name+extension]; file != "" {
				if icon := projectIconFile(directory, filepath.Join(folder, file)); icon != "" {
					return icon
				}
			}
		}
	}
	return ""
}

func projectIconFile(directory, relative string) string {
	if relative == "" || filepath.IsAbs(relative) || !slices.Contains(serviceIconExtensions, strings.ToLower(filepath.Ext(relative))) {
		return ""
	}
	root, err := filepath.EvalSymlinks(directory)
	if err != nil {
		return ""
	}
	root, err = filepath.Abs(root)
	if err != nil {
		return ""
	}
	path, err := filepath.EvalSymlinks(filepath.Join(root, relative))
	if err != nil || !pathWithin(root, path) {
		return ""
	}
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxIconFileBytes {
		return ""
	}
	return filepath.Join(directory, relative)
}
