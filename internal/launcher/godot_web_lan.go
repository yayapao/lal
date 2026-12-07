package launcher

import (
	"net"
	"net/url"
	"time"
)

// GetGodotWebLANURL returns an entry only when the selected local interface can
// reach the browser server. An external loopback-only server is never advertised.
func (a *App) GetGodotWebLANURL(id, host string) (string, error) {
	if !isLocalLANIPv4(host) {
		return "", nil
	}
	address, err := a.godotWebAccessURL(id)
	if err != nil {
		return "", err
	}
	address = godotLANURL(address, host)
	if address == "" {
		return "", nil
	}
	if reachable, _ := probeAccessURL(address, 200*time.Millisecond); reachable {
		return address, nil
	}
	return "", nil
}

func godotLANURL(address, host string) string {
	parsed, err := url.Parse(address)
	if err != nil || parsed.Hostname() == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return ""
	}
	port := parsed.Port()
	parsed.Host = host
	if port != "" {
		parsed.Host = net.JoinHostPort(host, port)
	}
	return parsed.String()
}

func isLocalLANIPv4(host string) bool {
	ip := net.ParseIP(host)
	if ip == nil || ip.To4() == nil || ip.IsLoopback() || ip.IsUnspecified() || ip.IsLinkLocalUnicast() {
		return false
	}
	addresses, _ := net.InterfaceAddrs()
	for _, address := range addresses {
		local, _, err := net.ParseCIDR(address.String())
		if err == nil && local.Equal(ip) {
			return true
		}
	}
	return false
}
