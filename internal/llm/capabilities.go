package llm

import (
	"fmt"
	"strings"
)

type CapabilityInputSource struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Required bool   `json:"required"`
}

type CapabilityConfig struct {
	ID            string   `json:"id"`
	Enabled       bool     `json:"enabled"`
	ProviderID    string   `json:"providerId"`
	Prompt        string   `json:"prompt"`
	InputSources  []string `json:"inputSources"`
	MaxInputChars int      `json:"maxInputChars"`
}

type CapabilityDefinition struct {
	ID      string                  `json:"id"`
	Name    string                  `json:"name"`
	Inputs  []CapabilityInputSource `json:"inputs"`
	Default CapabilityConfig        `json:"default"`
}

func CapabilityDefinitions() []CapabilityDefinition {
	return []CapabilityDefinition{
		{
			ID: "weekly-report", Name: "周报汇总",
			Inputs: []CapabilityInputSource{
				{ID: "git-history", Name: "统计期内的 Git 提交与差异"},
				{ID: "project-docs", Name: "项目 README 与执行约定"},
				{ID: "working-tree", Name: "未提交变更"},
				{ID: "user-notes", Name: "用户补充记录"},
			},
			Default: CapabilityConfig{ID: "weekly-report", MaxInputChars: 131072,
				InputSources: []string{"git-history", "project-docs", "user-notes"},
				Prompt:       "根据提供的项目资料生成精炼的中文周报。开头明确项目、起止日期、时区及实际资料范围。按完整事项合并相关改动，每条使用“简短事项：具体变化”，优先写用户可见的结果，避免照抄提交清单。仅纳入统计期内有证据的工作；未提交变更若缺少时间证据，单独列为待确认。不把计划当作完成，不把本地实现、测试、提交或推送等同于上线。某来源缺失时说明实际覆盖范围。每段及每条事项末尾不加句号。"},
		},
		{
			ID: "commit-message", Name: "生成提交信息",
			Inputs: []CapabilityInputSource{
				{ID: "staged-diff", Name: "已暂存差异", Required: true},
				{ID: "recent-commits", Name: "近期提交风格"},
				{ID: "project-docs", Name: "项目 README 与执行约定"},
				{ID: "user-notes", Name: "用户补充说明"},
			},
			Default: CapabilityConfig{ID: "commit-message", MaxInputChars: 32768,
				InputSources: []string{"staged-diff", "recent-commits", "user-notes"},
				Prompt:       "根据实际已暂存差异生成准确、简洁的 Git 提交信息。沿用仓库近期提交习惯；没有明确约定时使用简体中文。首行概括主要变化，必要时补充正文。只描述本次暂存区包含的改动，不把其他未提交工作、计划或补充说明当作已实现成果，不编造测试和发布状态。仅输出提交信息，不加代码围栏或解释。"},
		},
	}
}

func completeCapabilities(configs []CapabilityConfig) []CapabilityConfig {
	result := []CapabilityConfig{}
	known := map[string]bool{}
	for _, definition := range CapabilityDefinitions() {
		config := definition.Default
		for _, saved := range configs {
			if saved.ID == definition.ID {
				config = saved
				break
			}
		}
		result = append(result, config)
		known[definition.ID] = true
	}
	// Preserve unknown records when reading, rather than silently discarding data.
	for _, config := range configs {
		if !known[config.ID] {
			result = append(result, config)
		}
	}
	return result
}

func validateCapabilities(configs []CapabilityConfig, providers map[string]bool, active string) ([]CapabilityConfig, error) {
	definitions := map[string]CapabilityDefinition{}
	for _, definition := range CapabilityDefinitions() {
		definitions[definition.ID] = definition
	}
	seen := map[string]bool{}
	for _, config := range configs {
		if _, ok := definitions[config.ID]; !ok || seen[config.ID] {
			return nil, fmt.Errorf("LLM 能力标识无效或重复")
		}
		seen[config.ID] = true
	}
	result := completeCapabilities(configs)
	for index := range result {
		config := &result[index]
		definition := definitions[config.ID]
		config.Prompt = strings.TrimSpace(config.Prompt)
		if config.Prompt == "" || len([]rune(config.Prompt)) > 20000 {
			return nil, fmt.Errorf("%s：提示词不能为空或超过 20000 字", definition.Name)
		}
		if config.MaxInputChars < 4096 || config.MaxInputChars > 1000000 {
			return nil, fmt.Errorf("%s：输入资料预算应为 4096–1000000 字符", definition.Name)
		}
		if config.ProviderID != "" && !providers[config.ProviderID] {
			return nil, fmt.Errorf("%s：所选模型连接已不存在，请重新选择", definition.Name)
		}
		if config.Enabled && config.ProviderID == "" && !providers[active] {
			return nil, fmt.Errorf("%s：请先设置默认连接，或为该能力指定模型", definition.Name)
		}
		allowed := map[string]bool{}
		for _, source := range definition.Inputs {
			allowed[source.ID] = true
		}
		selected := map[string]bool{}
		for _, source := range config.InputSources {
			if !allowed[source] || selected[source] {
				return nil, fmt.Errorf("%s：输入范围无效或重复", definition.Name)
			}
			selected[source] = true
		}
		if len(selected) == 0 {
			return nil, fmt.Errorf("%s：请至少选择一种输入资料", definition.Name)
		}
		for _, source := range definition.Inputs {
			if source.Required && !selected[source.ID] {
				return nil, fmt.Errorf("%s：必须包含%s", definition.Name, source.Name)
			}
		}
	}
	return result, nil
}
