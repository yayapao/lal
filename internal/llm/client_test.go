package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestCompatibleProtocolsAndSavedCredentials(t *testing.T) {
	for _, mode := range []string{"openai", "anthropic"} {
		for _, stream := range []bool{false, true} {
			t.Run(fmt.Sprintf("%s/stream=%t", mode, stream), func(t *testing.T) {
				server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					var body map[string]any
					if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
						t.Error(err)
					}
					if body["model"] != "example-model" || body["stream"] != stream || body["enable_thinking"] != false || body["max_tokens"] != float64(512) || r.Header.Get("X-Tenant") != "example" {
						t.Errorf("incorrect request: %#v", body)
					}
					if mode == "openai" {
						if r.URL.Path != "/v1/chat/completions" || r.Header.Get("Authorization") != "Bearer private-api-key" {
							t.Error("OpenAI routing/auth incorrect")
						}
					} else {
						if r.URL.Path != "/v1/messages" || r.Header.Get("X-Api-Key") != "private-api-key" || r.Header.Get("anthropic-version") != "2023-06-01" {
							t.Error("Anthropic routing/auth incorrect")
						}
					}
					if stream {
						w.Header().Set("Content-Type", "text/event-stream")
						if mode == "openai" {
							fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"OK\"}}]}\n\ndata: [DONE]\n\n")
						} else {
							fmt.Fprint(w, "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"OK\"}}\n\ndata: {\"type\":\"message_stop\"}\n\n")
						}
					} else if mode == "openai" {
						fmt.Fprint(w, `{"choices":[{"message":{"content":"OK"}}]}`)
					} else {
						fmt.Fprint(w, `{"content":[{"type":"text","text":"OK"}]}`)
					}
				}))
				defer server.Close()
				s, _ := testStore(t)
				p := testProvider()
				p.Endpoint, p.Mode, p.Streaming = server.URL+"/v1", mode, stream
				p.ExtraBody["enable_thinking"], p.Headers["X-Tenant"] = false, "example"
				saveTestProvider(t, s, p)
				p.APIKey = ""
				result, err := s.Test(context.Background(), "test-request", p)
				if err != nil || result.Reply != "OK" {
					t.Fatalf("test = %#v, %v", result, err)
				}
			})
		}
	}
}

func TestErrorResponsesAndRedaction(t *testing.T) {
	for _, c := range []struct {
		status                  int
		contentType, body, want string
	}{
		{401, "application/json", `{"error":{"message":"invalid private-api-key"}}`, "HTTP 401"},
		{200, "application/json", `{"choices":[{"message":{"content":""}}]}`, "未返回文本"},
		{200, "text/html", "<html>not an API</html>", "有效 JSON"},
		{200, "text/event-stream", "data: {\"choices\":[{\"delta\":{\"content\":\"partial\"}}]}\n\n", "未完整结束"},
		{200, "text/event-stream", "data: {\"error\":{\"message\":\"private-api-key denied\"}}\n\n", "denied"},
		{200, "application/json", `{"error":{"message":"private-api-key denied"}}`, "denied"},
	} {
		t.Run(c.want, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", c.contentType)
				w.WriteHeader(c.status)
				fmt.Fprint(w, c.body)
			}))
			defer server.Close()
			s, _ := testStore(t)
			p := testProvider()
			p.Endpoint = server.URL
			_, err := s.Test(context.Background(), "test", p)
			if err == nil || !strings.Contains(err.Error(), c.want) || strings.Contains(err.Error(), p.APIKey) {
				t.Fatalf("unexpected error: %v", err)
			}
		})
	}
}

func TestCancellationAndCredentialRedirect(t *testing.T) {
	started, stopped := make(chan struct{}), make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		close(started)
		select {
		case <-r.Context().Done():
		case <-time.After(3 * time.Second):
		}
		close(stopped)
	}))
	defer server.Close()
	s, _ := testStore(t)
	p := testProvider()
	p.Endpoint = server.URL
	done := make(chan error, 1)
	go func() { _, err := s.Test(context.Background(), "cancel-me", p); done <- err }()
	select {
	case <-started:
	case <-time.After(3 * time.Second):
		t.Fatal("request never started")
	}
	s.CancelTest("cancel-me")
	select {
	case err := <-done:
		if err == nil {
			t.Fatal("cancel reported success")
		}
	case <-time.After(3 * time.Second):
		t.Fatal("cancel did not stop request")
	}
	select {
	case <-stopped:
	case <-time.After(4 * time.Second):
		t.Fatal("test server did not finish")
	}
	destination := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { t.Error("redirect followed with credentials") }))
	defer destination.Close()
	redirect := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, destination.URL, http.StatusTemporaryRedirect)
	}))
	defer redirect.Close()
	p.Endpoint = redirect.URL
	if _, err := s.Test(context.Background(), "redirect", p); err == nil || !strings.Contains(err.Error(), "307") {
		t.Fatalf("redirect accepted: %v", err)
	}
}
