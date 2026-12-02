package llm

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type memorySecrets struct {
	values map[string]string
	fail   bool
	onSet  func()
}

func (m *memorySecrets) Get(ref string) (string, error) { return m.values[ref], nil }
func (m *memorySecrets) Set(ref, value string) error {
	if m.fail {
		return errors.New("keychain locked")
	}
	m.values[ref] = value
	if m.onSet != nil {
		m.onSet()
	}
	return nil
}
func (m *memorySecrets) Delete(ref string) error { delete(m.values, ref); return nil }

func testStore(t *testing.T) (*Store, *memorySecrets) {
	t.Helper()
	secrets := &memorySecrets{values: map[string]string{}}
	return NewStore(filepath.Join(t.TempDir(), "llm.json"), secrets), secrets
}

func testProvider() ProviderInput {
	return ProviderInput{Provider: Provider{ID: "primary", Name: "Primary", Mode: "openai", Endpoint: "https://example.com/v1",
		Model: "example-model", ContextChars: 131072, TimeoutSeconds: 10, ExtraBody: map[string]any{}, Headers: map[string]string{}}, APIKey: "private-api-key"}
}

func saveTestProvider(t *testing.T, s *Store, p ProviderInput) Settings {
	t.Helper()
	settings, err := s.Save(SettingsInput{Providers: []ProviderInput{p}, ActiveProviderID: p.ID})
	if err != nil {
		t.Fatal(err)
	}
	return settings
}

func TestSettingsSecretsLifecycle(t *testing.T) {
	s, secrets := testStore(t)
	p := testProvider()
	settings := saveTestProvider(t, s, p)
	data, _ := os.ReadFile(s.path)
	publicData, _ := json.Marshal(settings)
	if strings.Contains(string(data), p.APIKey) || strings.Contains(string(publicData), p.APIKey) || !settings.Providers[0].HasAPIKey {
		t.Fatal("credential leaked or missing saved-key indicator")
	}
	info, _ := os.Stat(s.path)
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("settings permissions: %o", info.Mode().Perm())
	}
	p.APIKey = ""
	p.Name = "Renamed"
	settings, err := s.Save(SettingsInput{Providers: []ProviderInput{p}, ActiveProviderID: p.ID, Revision: settings.Revision})
	if err != nil || !settings.Providers[0].HasAPIKey || len(secrets.values) != 1 {
		t.Fatalf("blank key must retain credential: %v", err)
	}
	p.APIKey = "replacement-key"
	settings, err = s.Save(SettingsInput{Providers: []ProviderInput{p}, Revision: settings.Revision})
	if err != nil || len(secrets.values) != 1 {
		t.Fatalf("key replacement: %v", err)
	}
	for _, value := range secrets.values {
		if value != p.APIKey {
			t.Fatal("old credential retained")
		}
	}
	p.APIKey, p.ClearAPIKey = "", true
	settings, err = s.Save(SettingsInput{Providers: []ProviderInput{p}, Revision: settings.Revision})
	if err != nil || settings.Providers[0].HasAPIKey || len(secrets.values) != 0 {
		t.Fatalf("explicit clear: %v", err)
	}
	p.APIKey, p.ClearAPIKey = "new-key", false
	settings, err = s.Save(SettingsInput{Providers: []ProviderInput{p}, Revision: settings.Revision})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Save(SettingsInput{Providers: []ProviderInput{}, Revision: settings.Revision}); err != nil || len(secrets.values) != 0 {
		t.Fatalf("delete credential: %v", err)
	}
	reopened, err := NewStore(s.path, secrets).Get()
	if err != nil || len(reopened.Providers) != 0 {
		t.Fatal("saved state did not survive reopen")
	}
}

func TestSaveRejectsStaleAndRollsBackOnFailure(t *testing.T) {
	s, secrets := testStore(t)
	p := testProvider()
	settings := saveTestProvider(t, s, p)
	if _, err := s.Save(SettingsInput{Providers: []ProviderInput{p}}); err == nil {
		t.Fatal("stale revision accepted")
	}
	before, _ := os.ReadFile(s.path)
	secrets.fail = true
	if _, err := s.Save(SettingsInput{Providers: []ProviderInput{p}, Revision: settings.Revision}); err == nil {
		t.Fatal("keychain error ignored")
	}
	after, _ := os.ReadFile(s.path)
	if string(before) != string(after) {
		t.Fatal("failed save changed settings")
	}
	secrets.fail = false
	// Block the metadata rename after a new credential has been created.
	other := NewStore(filepath.Join(t.TempDir(), "blocked.json"), secrets)
	secrets.onSet = func() {
		if err := os.Mkdir(other.path, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := other.Save(SettingsInput{Providers: []ProviderInput{p}}); err == nil {
		t.Fatal("invalid path accepted")
	}
	if len(secrets.values) != 1 {
		t.Fatal("failed save leaked a credential")
	}
}

func TestCorruptSettingsAreNotOverwritten(t *testing.T) {
	s, _ := testStore(t)
	if err := os.WriteFile(s.path, []byte("invalid"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Save(SettingsInput{Providers: []ProviderInput{testProvider()}}); err == nil {
		t.Fatal("corrupt settings overwritten")
	}
	data, _ := os.ReadFile(s.path)
	if string(data) != "invalid" {
		t.Fatal("corrupt original not retained")
	}
}

func TestValidationAndEndpointNormalization(t *testing.T) {
	for _, mutate := range []func(*ProviderInput){
		func(p *ProviderInput) { p.ExtraBody["messages"] = []string{"override"} },
		func(p *ProviderInput) { p.Headers["AUTHORIZATION"] = "override" },
		func(p *ProviderInput) { p.Endpoint = "https://user:password@example.com/v1" },
		func(p *ProviderInput) { p.TimeoutSeconds = 0 },
		func(p *ProviderInput) { p.Headers["X-Example"] = "a\nb" },
	} {
		p := testProvider()
		mutate(&p)
		if _, err := validate(p); err == nil {
			t.Fatal("invalid configuration accepted")
		}
	}
	for _, c := range []struct{ mode, endpoint, want string }{
		{"openai", "https://example.com/v1/", "https://example.com/v1/chat/completions"},
		{"openai", "https://example.com/v1/chat/completions", "https://example.com/v1/chat/completions"},
		{"anthropic", "https://example.com", "https://example.com/v1/messages"},
		{"anthropic", "https://example.com/anthropic/v1", "https://example.com/anthropic/v1/messages"},
		{"anthropic", "https://example.com/v1/messages", "https://example.com/v1/messages"},
	} {
		p := testProvider()
		p.Mode, p.Endpoint = c.mode, c.endpoint
		if got := requestURL(p.Provider); got != c.want {
			t.Errorf("request URL = %s, want %s", got, c.want)
		}
	}
}
