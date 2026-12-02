//go:build !darwin || !cgo

package llm

import "fmt"

type Keychain struct{}

func (Keychain) Get(string) (string, error) { return "", keychainUnavailable() }
func (Keychain) Set(string, string) error   { return keychainUnavailable() }
func (Keychain) Delete(string) error        { return keychainUnavailable() }
func keychainUnavailable() error {
	return fmt.Errorf("API 密钥存储需要支持 Keychain 的 macOS 构建")
}
