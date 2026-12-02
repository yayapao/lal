package llm

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"strings"
)

func responseError(data []byte) string {
	var payload struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if json.Unmarshal(data, &payload) == nil && payload.Error.Message != "" {
		return limitText(payload.Error.Message, 400)
	}
	return "接口拒绝请求，请检查地址、API 模式、密钥及模型名称"
}

func readResponse(data []byte, mode string) (string, error) {
	var payload struct {
		Type    string          `json:"type"`
		Error   json.RawMessage `json:"error"`
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if json.Unmarshal(data, &payload) != nil {
		return "", fmt.Errorf("接口未返回有效 JSON")
	}
	if len(payload.Error) > 0 && string(payload.Error) != "null" {
		return "", fmt.Errorf("%s", responseError(data))
	}
	if mode == "openai" && len(payload.Choices) > 0 {
		return payload.Choices[0].Message.Content, nil
	}
	var result strings.Builder
	if mode == "anthropic" {
		for _, block := range payload.Content {
			if block.Type == "text" {
				result.WriteString(block.Text)
			}
		}
	}
	return result.String(), nil
}

func readStream(reader io.Reader, mode string) (string, error) {
	scanner := bufio.NewScanner(io.LimitReader(reader, 1024*1024+1))
	scanner.Buffer(make([]byte, 4096), 256*1024)
	var text strings.Builder
	var lines []string
	total := 0
	complete := false
	consume := func() error {
		if len(lines) == 0 {
			return nil
		}
		data := strings.Join(lines, "\n")
		lines = nil
		if data == "[DONE]" {
			complete = true
			return nil
		}
		var payload struct {
			Type    string          `json:"type"`
			Error   json.RawMessage `json:"error"`
			Choices []struct {
				Delta struct {
					Content string `json:"content"`
				} `json:"delta"`
				FinishReason *string `json:"finish_reason"`
			} `json:"choices"`
			Delta struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"delta"`
			Block struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"content_block"`
		}
		if json.Unmarshal([]byte(data), &payload) != nil {
			return fmt.Errorf("流式响应包含无效 JSON")
		}
		if len(payload.Error) > 0 && string(payload.Error) != "null" {
			return fmt.Errorf("%s", responseError([]byte(data)))
		}
		if mode == "openai" && len(payload.Choices) > 0 {
			text.WriteString(payload.Choices[0].Delta.Content)
			if payload.Choices[0].FinishReason != nil {
				complete = true
			}
		}
		if mode == "anthropic" {
			if payload.Type == "content_block_start" && payload.Block.Type == "text" {
				text.WriteString(payload.Block.Text)
			}
			if payload.Type == "content_block_delta" && payload.Delta.Type == "text_delta" {
				text.WriteString(payload.Delta.Text)
			}
			if payload.Type == "message_stop" {
				complete = true
			}
		}
		return nil
	}
	for scanner.Scan() {
		line := scanner.Text()
		total += len(line) + 1
		if total > 1024*1024 {
			return "", fmt.Errorf("流式响应超过 1 MB")
		}
		if line == "" {
			if err := consume(); err != nil {
				return "", err
			}
			if complete {
				return text.String(), nil
			}
		} else if strings.HasPrefix(line, "data:") {
			lines = append(lines, strings.TrimPrefix(strings.TrimPrefix(line, "data:"), " "))
		}
	}
	if err := scanner.Err(); err != nil {
		return "", fmt.Errorf("流式连接中断")
	}
	if err := consume(); err != nil {
		return "", err
	}
	if !complete {
		return "", fmt.Errorf("流式响应未完整结束，请重试")
	}
	return text.String(), nil
}
