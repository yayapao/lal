package llm

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
)

type Store struct {
	mu      sync.Mutex
	path    string
	secrets SecretStore
	tests   map[string]context.CancelFunc
}

func NewStore(path string, secrets SecretStore) *Store {
	return &Store{path: path, secrets: secrets, tests: map[string]context.CancelFunc{}}
}

func (s *Store) read() (storedSettings, error) {
	settings := storedSettings{Providers: []storedProvider{}}
	data, err := os.ReadFile(s.path)
	if errors.Is(err, os.ErrNotExist) {
		return settings, nil
	}
	if err != nil {
		return settings, fmt.Errorf("读取 LLM 配置失败：%w", err)
	}
	if len(data) > 2*1024*1024 || json.Unmarshal(data, &settings) != nil {
		return settings, fmt.Errorf("LLM 配置损坏或超过 2 MB，请检查配置文件")
	}
	return settings, nil
}

func public(settings storedSettings) Settings {
	result := Settings{Providers: []Provider{}, Capabilities: completeCapabilities(settings.Capabilities), ActiveProviderID: settings.ActiveProviderID, Revision: settings.Revision}
	for _, stored := range settings.Providers {
		p := stored.Provider
		p.HasAPIKey = stored.SecretRef != ""
		result.Providers = append(result.Providers, p)
	}
	return result
}

func (s *Store) Get() (Settings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	settings, err := s.read()
	return public(settings), err
}

func randomID() string {
	var data [16]byte
	if _, err := rand.Read(data[:]); err != nil {
		panic(err)
	}
	return hex.EncodeToString(data[:])
}

func (s *Store) Save(input SettingsInput) (Settings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	old, err := s.read()
	if err != nil {
		return Settings{}, err
	}
	if old.Revision != input.Revision {
		return Settings{}, fmt.Errorf("LLM 配置已在其他窗口修改，请重新打开设置")
	}
	if len(input.Providers) > 20 {
		return Settings{}, fmt.Errorf("最多保存 20 个连接")
	}
	seen := map[string]bool{}
	validated := []ProviderInput{}
	for _, p := range input.Providers {
		p, err = validate(p)
		if err != nil {
			return Settings{}, err
		}
		if seen[p.ID] {
			return Settings{}, fmt.Errorf("连接 ID 重复")
		}
		seen[p.ID] = true
		validated = append(validated, p)
	}
	if input.ActiveProviderID != "" && !seen[input.ActiveProviderID] {
		return Settings{}, fmt.Errorf("默认连接不存在")
	}
	if input.Capabilities == nil {
		input.Capabilities = old.Capabilities
	}
	capabilities, err := validateCapabilities(input.Capabilities, seen, input.ActiveProviderID)
	if err != nil {
		return Settings{}, err
	}
	refs := map[string]string{}
	for _, p := range old.Providers {
		refs[p.ID] = p.SecretRef
	}
	next := storedSettings{Providers: []storedProvider{}, Capabilities: capabilities, ActiveProviderID: input.ActiveProviderID, Revision: randomID()}
	created := []string{}
	committed := false
	defer func() {
		if !committed {
			for _, ref := range created {
				_ = s.secrets.Delete(ref)
			}
		}
	}()
	for _, p := range validated {
		ref := refs[p.ID]
		if p.ClearAPIKey {
			ref = ""
		}
		if p.APIKey != "" {
			ref = randomID()
			if err := s.secrets.Set(ref, p.APIKey); err != nil {
				return Settings{}, fmt.Errorf("保存 API 密钥失败：%w", err)
			}
			created = append(created, ref)
		}
		p.HasAPIKey = false
		next.Providers = append(next.Providers, storedProvider{Provider: p.Provider, SecretRef: ref})
	}
	if err := s.write(next); err != nil {
		return Settings{}, err
	}
	committed = true
	used := map[string]bool{}
	for _, p := range next.Providers {
		used[p.SecretRef] = true
	}
	for _, p := range old.Providers {
		if p.SecretRef != "" && !used[p.SecretRef] {
			_ = s.secrets.Delete(p.SecretRef)
		}
	}
	return public(next), nil
}

func (s *Store) write(settings storedSettings) error {
	data, err := json.Marshal(settings)
	if err != nil || len(data) > 2*1024*1024 {
		return fmt.Errorf("LLM 配置超过 2 MB，请减少自定义请求内容")
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0o700); err != nil {
		return err
	}
	file, err := os.CreateTemp(filepath.Dir(s.path), ".llm-*.json")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	defer file.Close()
	if err = file.Chmod(0o600); err == nil {
		_, err = file.Write(data)
	}
	if err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Rename(file.Name(), s.path)
	}
	if err != nil {
		return fmt.Errorf("保存 LLM 配置失败：%w", err)
	}
	return nil
}
