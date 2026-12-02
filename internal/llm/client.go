package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

func (s *Store) testKey(input ProviderInput) (string, error) {
	if input.APIKey != "" || input.ClearAPIKey {
		return input.APIKey, nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	settings, err := s.read()
	if err != nil {
		return "", err
	}
	for _, p := range settings.Providers {
		if p.ID == input.ID && p.SecretRef != "" {
			return s.secrets.Get(p.SecretRef)
		}
	}
	return "", nil
}

func (s *Store) Test(ctx context.Context, id string, input ProviderInput) (TestResult, error) {
	input, err := validate(input)
	if err != nil {
		return TestResult{}, err
	}
	if !providerID.MatchString(id) {
		return TestResult{}, fmt.Errorf("测试标识无效")
	}
	ctx, cancel := context.WithTimeout(ctx, time.Duration(input.TimeoutSeconds)*time.Second)
	s.mu.Lock()
	if s.tests[id] != nil {
		s.mu.Unlock()
		cancel()
		return TestResult{}, fmt.Errorf("该连接测试已在运行")
	}
	s.tests[id] = cancel
	s.mu.Unlock()
	defer func() {
		cancel()
		s.mu.Lock()
		delete(s.tests, id)
		s.mu.Unlock()
	}()
	key, err := s.testKey(input)
	if err != nil {
		return TestResult{}, err
	}
	if err := ctx.Err(); err != nil {
		return TestResult{}, fmt.Errorf("连接测试已取消")
	}
	started := time.Now()
	reply, err := generate(ctx, input.Provider, key)
	if err != nil {
		message := err.Error()
		for _, secret := range append([]string{key}, headerValues(input.Headers)...) {
			if secret != "" {
				message = strings.ReplaceAll(message, secret, "[已隐藏]")
			}
		}
		return TestResult{}, fmt.Errorf("%s", message)
	}
	return TestResult{Reply: limitText(reply, 160), ElapsedMS: time.Since(started).Milliseconds()}, nil
}

func headerValues(headers map[string]string) []string {
	values := []string{}
	for _, value := range headers {
		values = append(values, value)
	}
	return values
}

func limitText(text string, length int) string {
	runes := []rune(text)
	if len(runes) > length {
		return string(runes[:length]) + "…"
	}
	return text
}

func generate(ctx context.Context, p Provider, key string) (string, error) {
	body := map[string]any{}
	for name, value := range p.ExtraBody {
		body[name] = value
	}
	body["model"], body["stream"], body["max_tokens"] = p.Model, p.Streaming, 512
	body["messages"] = []map[string]string{{"role": "user", "content": "Reply briefly with OK."}}
	data, err := json.Marshal(body)
	if err != nil {
		return "", fmt.Errorf("请求内容无法编码")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, requestURL(p), bytes.NewReader(data))
	if err != nil {
		return "", fmt.Errorf("Endpoint 无效")
	}
	for name, value := range p.Headers {
		request.Header.Set(name, value)
	}
	request.Header.Set("Content-Type", "application/json")
	if p.Streaming {
		request.Header.Set("Accept", "text/event-stream, application/json")
	}
	if p.Mode == "anthropic" {
		request.Header.Set("anthropic-version", "2023-06-01")
		if key != "" {
			request.Header.Set("x-api-key", key)
		}
	} else if key != "" {
		request.Header.Set("Authorization", "Bearer "+key)
	}
	// Never forward credentials to a different URL through an HTTP redirect.
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, err := client.Do(request)
	if err != nil {
		if ctx.Err() != nil {
			return "", fmt.Errorf("连接测试已取消或超时")
		}
		return "", fmt.Errorf("请求失败，请检查 Endpoint、网络及 TLS 配置")
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		data, _ := io.ReadAll(io.LimitReader(response.Body, 8192))
		return "", fmt.Errorf("HTTP %d：%s", response.StatusCode, responseError(data))
	}
	var reply string
	if strings.Contains(strings.ToLower(response.Header.Get("Content-Type")), "text/event-stream") {
		reply, err = readStream(response.Body, p.Mode)
	} else {
		var data []byte
		data, err = io.ReadAll(io.LimitReader(response.Body, 1024*1024+1))
		if len(data) > 1024*1024 {
			return "", fmt.Errorf("模型响应超过 1 MB")
		}
		if err == nil {
			reply, err = readResponse(data, p.Mode)
		}
	}
	if err != nil {
		if ctx.Err() != nil {
			return "", fmt.Errorf("连接测试已取消或超时")
		}
		return "", fmt.Errorf("模型响应读取失败：%s", err)
	}
	reply = strings.TrimSpace(reply)
	if reply == "" {
		return "", fmt.Errorf("接口已响应，但模型未返回文本内容")
	}
	// A gateway can echo credentials even in a successful response.
	if key != "" {
		reply = strings.ReplaceAll(reply, key, "[已隐藏]")
	}
	return reply, nil
}
