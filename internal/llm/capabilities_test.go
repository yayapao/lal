package llm

import (
	"os"
	"strings"
	"testing"
)

func TestCapabilityDefaultsAndCompatibility(t *testing.T) {
	s, secrets := testStore(t)
	p := testProvider()
	settings := saveTestProvider(t, s, p)
	if len(settings.Capabilities) != 2 || settings.Capabilities[0].Enabled {
		t.Fatal("capabilities should start disabled with safe defaults")
	}
	config := settings.Capabilities[0]
	config.Enabled, config.Prompt, config.InputSources = true, "自定义周报提示词", []string{"git-history"}
	settings, err := s.Save(SettingsInput{Providers: []ProviderInput{p}, ActiveProviderID: p.ID, Capabilities: []CapabilityConfig{config}, Revision: settings.Revision})
	if err != nil {
		t.Fatal(err)
	}
	// Older callers that omit capabilities must not reset saved capability choices.
	p.APIKey = ""
	settings, err = s.Save(SettingsInput{Providers: []ProviderInput{p}, ActiveProviderID: p.ID, Revision: settings.Revision})
	if err != nil || settings.Capabilities[0].Prompt != config.Prompt || !settings.Capabilities[0].Enabled {
		t.Fatalf("capability reset: %v", err)
	}
	reopened, err := NewStore(s.path, secrets).Get()
	if err != nil || reopened.Capabilities[0].InputSources[0] != "git-history" {
		t.Fatal("scope did not survive reopening", err)
	}
	// A pre-capabilities settings file is upgraded in memory without changing it on read.
	legacy := `{"providers":[],"activeProviderId":"","revision":"legacy"}`
	if err := os.WriteFile(s.path, []byte(legacy), 0o600); err != nil {
		t.Fatal(err)
	}
	loaded, err := s.Get()
	if err != nil || len(loaded.Capabilities) != 2 {
		t.Fatal("legacy file unreadable", err)
	}
	data, _ := os.ReadFile(s.path)
	if string(data) != legacy {
		t.Fatal("reading settings modified the original")
	}
}

func TestCapabilityRoutingAndBudget(t *testing.T) {
	s, _ := testStore(t)
	first := testProvider()
	first.APIKey = ""
	first.ContextChars = 16384
	second := first
	second.ID, second.Name, second.Model, second.ContextChars = "secondary", "Secondary", "second-model", 65536
	config := CapabilityDefinitions()[0].Default
	config.Enabled = true
	settings, err := s.Save(SettingsInput{Providers: []ProviderInput{first, second}, ActiveProviderID: first.ID, Capabilities: []CapabilityConfig{config}})
	if err != nil {
		t.Fatal(err)
	}
	resolved, model, err := s.ResolveCapability(config.ID)
	if err != nil || model.ID != first.ID || resolved.MaxInputChars != first.ContextChars {
		t.Fatalf("default route or model budget incorrect: %#v %v", resolved, err)
	}
	settings, err = s.Save(SettingsInput{Providers: []ProviderInput{first, second}, ActiveProviderID: second.ID, Revision: settings.Revision})
	if err != nil {
		t.Fatal(err)
	}
	_, model, err = s.ResolveCapability(config.ID)
	if err != nil || model.ID != second.ID {
		t.Fatal("following default did not update", err)
	}
	config.ProviderID, config.MaxInputChars = first.ID, 8192
	settings, err = s.Save(SettingsInput{Providers: []ProviderInput{first, second}, ActiveProviderID: second.ID, Capabilities: []CapabilityConfig{config}, Revision: settings.Revision})
	if err != nil {
		t.Fatal(err)
	}
	resolved, model, err = s.ResolveCapability(config.ID)
	if err != nil || model.ID != first.ID || resolved.MaxInputChars != 8192 {
		t.Fatal("explicit route or capability budget ignored", err)
	}
	config.Enabled = false
	if _, err := s.Save(SettingsInput{Providers: []ProviderInput{first, second}, ActiveProviderID: second.ID, Capabilities: []CapabilityConfig{config}, Revision: settings.Revision}); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.ResolveCapability(config.ID); err == nil {
		t.Fatal("disabled capability resolved")
	}
}

func TestCapabilityValidationPreservesSavedConfiguration(t *testing.T) {
	for _, test := range []struct {
		name   string
		mutate func(*CapabilityConfig)
	}{
		{"unknown capability", func(c *CapabilityConfig) { c.ID = "unknown" }},
		{"missing model", func(c *CapabilityConfig) { c.ProviderID = "deleted-model" }},
		{"blank prompt", func(c *CapabilityConfig) { c.Prompt = "  " }},
		{"oversized prompt", func(c *CapabilityConfig) { c.Prompt = strings.Repeat("a", 20001) }},
		{"invalid scope", func(c *CapabilityConfig) { c.InputSources = []string{"private-files"} }},
		{"empty scope", func(c *CapabilityConfig) { c.InputSources = []string{} }},
		{"duplicate scope", func(c *CapabilityConfig) { c.InputSources = []string{"staged-diff", "staged-diff"} }},
		{"missing staged diff", func(c *CapabilityConfig) { c.InputSources = []string{"user-notes"} }},
		{"invalid budget", func(c *CapabilityConfig) { c.MaxInputChars = 1 }},
	} {
		t.Run(test.name, func(t *testing.T) {
			s, _ := testStore(t)
			p := testProvider()
			p.APIKey = ""
			settings := saveTestProvider(t, s, p)
			before, _ := os.ReadFile(s.path)
			config := CapabilityDefinitions()[1].Default
			test.mutate(&config)
			if _, err := s.Save(SettingsInput{Providers: []ProviderInput{p}, ActiveProviderID: p.ID, Capabilities: []CapabilityConfig{config}, Revision: settings.Revision}); err == nil {
				t.Fatal("invalid capability accepted")
			}
			after, _ := os.ReadFile(s.path)
			if string(before) != string(after) {
				t.Fatal("invalid save changed configuration")
			}
		})
	}
	s, _ := testStore(t)
	config := CapabilityDefinitions()[0].Default
	config.Enabled = true
	if _, err := s.Save(SettingsInput{Capabilities: []CapabilityConfig{config}}); err == nil {
		t.Fatal("enabled capability with no model accepted")
	}
	config.Enabled = false
	if _, err := s.Save(SettingsInput{Capabilities: []CapabilityConfig{config, config}}); err == nil {
		t.Fatal("duplicate capabilities accepted")
	}
}
