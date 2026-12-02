package launcher

import (
	"context"
	"lal/internal/llm"
	"path/filepath"
	"strings"
)

func newLLMStore(configPath string) *llm.Store {
	return llm.NewStore(strings.TrimSuffix(configPath, filepath.Ext(configPath))+".llm.json", llm.Keychain{})
}

func (a *App) GetLLMSettings() (llm.Settings, error)          { return a.llm.Get() }
func (a *App) GetLLMCapabilities() []llm.CapabilityDefinition { return llm.CapabilityDefinitions() }
func (a *App) SaveLLMSettings(input llm.SettingsInput) (llm.Settings, error) {
	return a.llm.Save(input)
}
func (a *App) TestLLMProvider(id string, input llm.ProviderInput) (llm.TestResult, error) {
	ctx := a.ctx
	if ctx == nil {
		ctx = context.Background()
	}
	return a.llm.Test(ctx, id, input)
}
func (a *App) CancelLLMTest(id string) { a.llm.CancelTest(id) }
