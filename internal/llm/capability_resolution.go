package llm

import "fmt"

// ResolveCapability applies current model routing and both input budgets at use time.
func (s *Store) ResolveCapability(id string) (CapabilityConfig, Provider, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	settings, err := s.read()
	if err != nil {
		return CapabilityConfig{}, Provider{}, err
	}
	providers := map[string]bool{}
	for _, provider := range settings.Providers {
		providers[provider.ID] = true
	}
	configs, err := validateCapabilities(settings.Capabilities, providers, settings.ActiveProviderID)
	if err != nil {
		return CapabilityConfig{}, Provider{}, err
	}
	for _, config := range configs {
		if config.ID != id {
			continue
		}
		if !config.Enabled {
			return CapabilityConfig{}, Provider{}, fmt.Errorf("该 LLM 能力尚未启用")
		}
		providerID := config.ProviderID
		if providerID == "" {
			providerID = settings.ActiveProviderID
		}
		for _, stored := range settings.Providers {
			if stored.ID != providerID {
				continue
			}
			if config.MaxInputChars > stored.ContextChars {
				config.MaxInputChars = stored.ContextChars
			}
			provider := stored.Provider
			provider.HasAPIKey = stored.SecretRef != ""
			return config, provider, nil
		}
	}
	return CapabilityConfig{}, Provider{}, fmt.Errorf("LLM 能力不存在或模型连接不可用")
}
