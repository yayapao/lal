package launcher

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

// BuildMatrix describes independent choices, never precomputed combinations.
type BuildMatrix struct {
	Command       string        `json:"command"`
	OutputRoot    string        `json:"outputRoot"`
	Systems       []BuildOption `json:"systems"`
	Distributions []BuildOption `json:"distributions"`
	Languages     []BuildOption `json:"languages"`
	Advertising   []BuildOption `json:"advertising"`
}

type BuildOption struct {
	ID      string   `json:"id"`
	Name    string   `json:"name"`
	Args    []string `json:"args"`
	Systems []string `json:"systems,omitempty"`
}

type BuildSelection struct {
	System       string `json:"system"`
	Distribution string `json:"distribution"`
	Language     string `json:"language"`
	Advertising  string `json:"advertising"`
}

type BuildPreview struct {
	Command    string `json:"command"`
	Name       string `json:"name"`
	OutputRoot string `json:"outputRoot"`
}

var buildPlaceholder = regexp.MustCompile(`\{[^{}]*\}`)
var plainShellArgument = regexp.MustCompile(`^[a-zA-Z0-9_./:=+-]+$`)

func validateBuildMatrix(matrix *BuildMatrix) error {
	if matrix == nil {
		return nil
	}
	if strings.TrimSpace(matrix.Command) == "" || len(matrix.Command) > maxCleanCommandLength {
		return fmt.Errorf("组合构建须填写基础命令，且不能超过 %d 字节", maxCleanCommandLength)
	}
	if strings.TrimSpace(matrix.OutputRoot) == "" || len(matrix.OutputRoot) > 500 || strings.ContainsRune(matrix.OutputRoot, 0) {
		return fmt.Errorf("组合构建须填写有效的产物目录")
	}
	for _, placeholder := range buildPlaceholder.FindAllString(matrix.OutputRoot, -1) {
		if !slices.Contains([]string{"{system}", "{distribution}", "{language}", "{advertising}"}, placeholder) {
			return fmt.Errorf("产物目录中的占位符无效：%s", placeholder)
		}
	}
	groups := []struct {
		name    string
		options []BuildOption
	}{{"系统", matrix.Systems}, {"发布平台", matrix.Distributions}, {"语言", matrix.Languages}, {"广告", matrix.Advertising}}
	for _, group := range groups {
		if len(group.options) == 0 || len(group.options) > 16 {
			return fmt.Errorf("%s须配置 1–16 个选项", group.name)
		}
		seen := map[string]bool{}
		for _, option := range group.options {
			if !buildProfileID.MatchString(option.ID) || seen[option.ID] || strings.TrimSpace(option.Name) == "" || len([]rune(option.Name)) > 80 {
				return fmt.Errorf("%s选项的 ID 或名称无效", group.name)
			}
			seen[option.ID] = true
			if len(option.Args) > 16 {
				return fmt.Errorf("%s选项参数过多", group.name)
			}
			for _, arg := range option.Args {
				if len(arg) > maxCleanCommandLength || strings.ContainsRune(arg, 0) {
					return fmt.Errorf("%s选项参数无效", group.name)
				}
			}
			for _, system := range option.Systems {
				if !slices.ContainsFunc(matrix.Systems, func(item BuildOption) bool { return item.ID == system }) {
					return fmt.Errorf("%s引用了不存在的系统：%s", group.name, system)
				}
			}
		}
	}
	return nil
}

func detectedBuildMatrix(directory string) (*BuildMatrix, error) {
	data := readDetectionText(filepath.Join(directory, lalManifestFilename))
	if data == "" {
		return nil, nil
	}
	var manifest lalProjectManifest
	if err := json.Unmarshal([]byte(data), &manifest); err != nil {
		return nil, err
	}
	return manifest.BuildMatrix, validateBuildMatrix(manifest.BuildMatrix)
}

func applyDetectedBuildMatrix(result *ProjectDetection) {
	matrix, err := detectedBuildMatrix(result.Directory)
	if err != nil {
		result.Warnings = append(result.Warnings, ".lal.json 组合构建无效，已忽略："+err.Error())
		return
	}
	result.BuildMatrix = matrix
}

func shellBuildArgument(value string) string {
	if plainShellArgument.MatchString(value) {
		return value
	}
	return "'" + strings.ReplaceAll(value, "'", "'\"'\"'") + "'"
}

func composeGameBuild(service Service, selection BuildSelection) (BuildPreview, error) {
	matrix := service.BuildMatrix
	if service.Module != moduleGame || matrix == nil {
		return BuildPreview{}, fmt.Errorf("请先配置游戏的组合构建")
	}
	if err := validateBuildMatrix(matrix); err != nil {
		return BuildPreview{}, err
	}
	groups := []struct {
		key, value string
		options    []BuildOption
	}{{"system", selection.System, matrix.Systems}, {"distribution", selection.Distribution, matrix.Distributions},
		{"language", selection.Language, matrix.Languages}, {"advertising", selection.Advertising, matrix.Advertising}}
	command, output := strings.TrimSpace(matrix.Command), matrix.OutputRoot
	names := []string{}
	for _, group := range groups {
		index := slices.IndexFunc(group.options, func(option BuildOption) bool { return option.ID == group.value })
		if index < 0 {
			return BuildPreview{}, fmt.Errorf("构建选项不存在：%s", group.key)
		}
		option := group.options[index]
		if len(option.Systems) > 0 && !slices.Contains(option.Systems, selection.System) {
			return BuildPreview{}, fmt.Errorf("%s不支持所选系统", option.Name)
		}
		for _, arg := range option.Args {
			command += " " + shellBuildArgument(arg)
		}
		output = strings.ReplaceAll(output, "{"+group.key+"}", option.ID)
		names = append(names, option.Name)
	}
	command += " --output-root " + shellBuildArgument(output)
	if len(command) > maxCleanCommandLength {
		return BuildPreview{}, fmt.Errorf("组合命令不能超过 %d 字节", maxCleanCommandLength)
	}
	return BuildPreview{Command: command, Name: strings.Join(names, " · "), OutputRoot: output}, nil
}

// PreviewGameBuild uses exactly the same validation and composition as execution.
func (m *serviceManager) PreviewGameBuild(id string, selection BuildSelection) (BuildPreview, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	service, ok := m.serviceByIDLocked(id)
	if !ok {
		return BuildPreview{}, fmt.Errorf("游戏不存在")
	}
	return composeGameBuild(service, selection)
}

func (m *serviceManager) BuildGameSelection(id string, selection BuildSelection) error {
	return m.startGameProcess(id, true, "", &selection)
}
