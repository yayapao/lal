package llm

// Provider never includes a stored credential in responses to the frontend.
type Provider struct {
	ID             string            `json:"id"`
	Name           string            `json:"name"`
	Mode           string            `json:"mode"`
	Endpoint       string            `json:"endpoint"`
	Model          string            `json:"model"`
	ContextChars   int               `json:"contextChars"`
	TimeoutSeconds int               `json:"timeoutSeconds"`
	Streaming      bool              `json:"streaming"`
	ExtraBody      map[string]any    `json:"extraBody"`
	Headers        map[string]string `json:"headers"`
	HasAPIKey      bool              `json:"hasApiKey"`
}

type ProviderInput struct {
	Provider
	APIKey      string `json:"apiKey"`
	ClearAPIKey bool   `json:"clearApiKey"`
}

type Settings struct {
	Providers        []Provider         `json:"providers"`
	Capabilities     []CapabilityConfig `json:"capabilities"`
	ActiveProviderID string             `json:"activeProviderId"`
	Revision         string             `json:"revision"`
}

type SettingsInput struct {
	Providers        []ProviderInput    `json:"providers"`
	Capabilities     []CapabilityConfig `json:"capabilities,omitempty"`
	ActiveProviderID string             `json:"activeProviderId"`
	Revision         string             `json:"revision"`
}

type TestResult struct {
	Reply     string `json:"reply"`
	ElapsedMS int64  `json:"elapsedMs"`
}

type SecretStore interface {
	Get(string) (string, error)
	Set(string, string) error
	Delete(string) error
}

type storedProvider struct {
	Provider
	SecretRef string `json:"secretRef,omitempty"`
}

type storedSettings struct {
	Providers        []storedProvider   `json:"providers"`
	Capabilities     []CapabilityConfig `json:"capabilities,omitempty"`
	ActiveProviderID string             `json:"activeProviderId"`
	Revision         string             `json:"revision"`
}

func (s *Store) CancelTest(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if cancel := s.tests[id]; cancel != nil {
		cancel()
	}
}

func (s *Store) CancelAll() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, cancel := range s.tests {
		cancel()
	}
}
