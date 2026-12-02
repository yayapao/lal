package llm

import (
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

var providerID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,80}$`)
var headerName = regexp.MustCompile("^[!#$%&'*+.^_`|~0-9A-Za-z-]+$")

func validate(input ProviderInput) (ProviderInput, error) {
	p := &input.Provider
	p.Name, p.Endpoint, p.Model = strings.TrimSpace(p.Name), strings.TrimRight(strings.TrimSpace(p.Endpoint), "/"), strings.TrimSpace(p.Model)
	if !providerID.MatchString(p.ID) || p.Name == "" || len([]rune(p.Name)) > 80 {
		return input, fmt.Errorf("连接名称不能为空或超过 80 字，连接 ID 必须有效")
	}
	if p.Mode != "openai" && p.Mode != "anthropic" {
		return input, fmt.Errorf("请选择 OpenAI 兼容或 Anthropic 兼容模式")
	}
	u, err := url.Parse(p.Endpoint)
	if err != nil || u.Hostname() == "" || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return input, fmt.Errorf("Endpoint 必须是 HTTP 或 HTTPS 地址，且不包含账号、查询参数或片段")
	}
	if len(p.Endpoint) > 2048 || p.Model == "" || len(p.Model) > 256 {
		return input, fmt.Errorf("请填写模型名称，并检查地址和模型名称长度")
	}
	if p.ContextChars < 4096 || p.ContextChars > 1000000 || p.TimeoutSeconds < 10 || p.TimeoutSeconds > 1800 {
		return input, fmt.Errorf("输入资料预算应为 4096–1000000 字符，请求超时应为 10–1800 秒")
	}
	if len(input.APIKey) > 16384 || strings.ContainsAny(input.APIKey, "\r\n\x00") || (input.ClearAPIKey && input.APIKey != "") {
		return input, fmt.Errorf("API 密钥格式无效，不能同时清除和替换密钥")
	}
	for key := range p.ExtraBody {
		switch strings.ToLower(key) {
		case "model", "messages", "stream", "system", "max_tokens", "max_completion_tokens":
			return input, fmt.Errorf("额外请求体不能覆盖核心字段 %s", key)
		}
	}
	data, err := json.Marshal(p.ExtraBody)
	if err != nil || len(data) > 32768 {
		return input, fmt.Errorf("额外请求体必须是有效 JSON，且不能超过 32 KB")
	}
	if len(p.Headers) > 32 {
		return input, fmt.Errorf("自定义请求头不能超过 32 项")
	}
	seen := map[string]bool{}
	for name, value := range p.Headers {
		lower := strings.ToLower(name)
		if !headerName.MatchString(name) || len(value) > 4096 || strings.ContainsAny(value, "\r\n\x00") || seen[lower] {
			return input, fmt.Errorf("自定义请求头格式无效或重复")
		}
		seen[lower] = true
		switch lower {
		case "authorization", "x-api-key", "content-type", "anthropic-version", "host", "content-length", "connection":
			return input, fmt.Errorf("自定义请求头不能覆盖 %s，请使用对应配置字段", name)
		}
	}
	return input, nil
}

func requestURL(p Provider) string {
	endpoint := strings.TrimRight(p.Endpoint, "/")
	if p.Mode == "openai" {
		if strings.HasSuffix(endpoint, "/chat/completions") {
			return endpoint
		}
		return endpoint + "/chat/completions"
	}
	if strings.HasSuffix(endpoint, "/messages") {
		return endpoint
	}
	if strings.HasSuffix(endpoint, "/v1") {
		return endpoint + "/messages"
	}
	return endpoint + "/v1/messages"
}
