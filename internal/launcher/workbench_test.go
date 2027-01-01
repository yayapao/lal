package launcher

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestWorkbenchHTTP(t *testing.T) {
	for _, code := range []int{200, 500, 302, 204} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Location", "http://localhost/")
			w.WriteHeader(code)
		}))
		_, err := probeHTTP(server.URL)
		server.Close()
		if (err == nil) != (code/100 == 2) {
			t.Fatalf("status %d: %v", code, err)
		}
	}
	for _, u := range []string{"https://example.org", "file:///tmp/test", "http://user@localhost"} {
		if _, err := localURL(u); err == nil {
			t.Errorf("accepted %s", u)
		}
	}
}

func TestWorkbenchLogRetention(t *testing.T) {
	m := testApp(t)
	for i := 0; i < 1500; i++ {
		m.storeLogLocked("a", LogEntry{Text: fmt.Sprint(i)})
	}
	for _, run := range []string{"a", "b", "c", "d"} {
		m.storeLogLocked("a", LogEntry{Run: run, Stream: "system"})
		for i := 0; i < 1201; i++ {
			m.storeLogLocked("a", LogEntry{Run: run, Text: fmt.Sprint(i)})
		}
	}
	entries := m.GetLogs("a")
	if len(entries) != 4800 || entries[0].Text != "300" || entries[1200].Run != "b" || entries[1200].Text != "1" {
		t.Fatalf("incorrect retention: %d", len(entries))
	}
}
