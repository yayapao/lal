//go:build darwin && cgo && keychain_integration

package llm

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

// Run explicitly against the login keychain; only synthetic temporary keys are used.
func TestNativeKeychainRoundTrip(t *testing.T) {
	secrets := Keychain{}
	s := NewStore(filepath.Join(t.TempDir(), "llm.json"), secrets)
	p := testProvider()
	p.APIKey = "lal-integration-" + randomID()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+p.APIKey {
			t.Error("stored credential not used")
		}
		fmt.Fprint(w, `{"choices":[{"message":{"content":"OK"}}]}`)
	}))
	defer server.Close()
	p.Endpoint = server.URL
	settings := saveTestProvider(t, s, p)
	stored, err := s.read()
	if err != nil {
		t.Fatal(err)
	}
	ref := stored.Providers[0].SecretRef
	defer secrets.Delete(ref)
	value, err := secrets.Get(ref)
	if err != nil || value != p.APIKey {
		t.Fatal("Keychain read failed", err)
	}
	input := p
	input.APIKey = ""
	result, err := s.Test(context.Background(), "native-keychain", input)
	if err != nil || result.Reply != "OK" {
		t.Fatal("request using saved Keychain credential failed", err)
	}
	input.ClearAPIKey = true
	if _, err := s.Save(SettingsInput{Providers: []ProviderInput{input}, Revision: settings.Revision}); err != nil {
		t.Fatal(err)
	}
	if _, err := secrets.Get(ref); err == nil {
		t.Fatal("cleared credential remains in Keychain")
	}
}
