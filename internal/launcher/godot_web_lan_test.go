package launcher

import (
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestGodotLANURLPreservesEntry(t *testing.T) {
	for _, test := range []struct{ address, want string }{
		{"http://127.0.0.1:18043/gem-duel/index.html", "http://192.168.1.8:18043/gem-duel/index.html"},
		{"https://localhost:18443/play%20game.html?lang=zh#start", "https://192.168.1.8:18443/play%20game.html?lang=zh#start"},
		{"http://[::1]/index.html", "http://192.168.1.8/index.html"},
		{"file:///tmp/index.html", ""},
		{"/index.html", ""},
	} {
		if got := godotLANURL(test.address, "192.168.1.8"); got != test.want {
			t.Errorf("%s: got %q, want %q", test.address, got, test.want)
		}
	}
}

func localLANTestIP(t *testing.T) string {
	t.Helper()
	addresses, _ := net.InterfaceAddrs()
	for _, address := range addresses {
		ip, _, err := net.ParseCIDR(address.String())
		if err == nil && isLocalLANIPv4(ip.String()) {
			return ip.String()
		}
	}
	t.Skip("no local LAN IPv4 interface")
	return ""
}

func TestGodotManagedWebIsReachableThroughLAN(t *testing.T) {
	host := localLANTestIP(t)
	app := testApp(t)
	service := godotWebFixture(t, app, "")
	if err := app.StartGodotWeb(service.ID); err != nil {
		t.Fatal(err)
	}
	address, err := app.GetGodotWebLANURL(service.ID, host)
	if err != nil || address == "" {
		t.Fatalf("missing LAN entry: %q %v", address, err)
	}
	parsed, _ := url.Parse(address)
	if parsed.Hostname() != host || !strings.HasSuffix(parsed.Path, "/play.html") {
		t.Fatalf("wrong entry: %s", address)
	}
	local := serviceState(t, app, service.ID).GodotWeb.URL
	if !strings.HasPrefix(local, "http://127.0.0.1:") {
		t.Fatalf("local browser entry must remain usable: %s", local)
	}
	client := &http.Client{Transport: &http.Transport{Proxy: nil}, Timeout: time.Second}
	defer client.CloseIdleConnections()
	response, err := client.Get(address)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK || !strings.Contains(string(body), "Game") {
		t.Fatalf("LAN entry did not serve the exported game: %s %s", response.Status, body)
	}
	for _, invalid := range []string{"127.0.0.1", "0.0.0.0", "203.0.113.8", "not-an-ip"} {
		if address, err := app.GetGodotWebLANURL(service.ID, invalid); err != nil || address != "" {
			t.Fatalf("advertised invalid LAN host %q: %q %v", invalid, address, err)
		}
	}
}

func TestGodotExternalLANEntryRequiresReachability(t *testing.T) {
	host := localLANTestIP(t)
	for _, bind := range []string{"127.0.0.1:0", "0.0.0.0:0"} {
		t.Run(bind, func(t *testing.T) {
			listener, err := net.Listen("tcp4", bind)
			if err != nil {
				t.Fatal(err)
			}
			defer listener.Close()
			app := testApp(t)
			address := "http://" + net.JoinHostPort("127.0.0.1", strings.Split(listener.Addr().String(), ":")[1]) + "/play.html?lang=zh"
			service := godotWebFixture(t, app, address)
			_, err = app.UpdateService(service.ID, ServiceInput{Name: service.Name, Module: moduleGame, Directory: service.Directory, Command: "godot --path .", URL: address})
			if err != nil {
				t.Fatal(err)
			}
			entry, err := app.GetGodotWebLANURL(service.ID, host)
			if err != nil {
				t.Fatal(err)
			}
			if bind == "127.0.0.1:0" && entry != "" {
				t.Fatalf("advertised a loopback-only server: %s", entry)
			}
			if bind == "0.0.0.0:0" && entry != godotLANURL(address, host) {
				t.Fatalf("missing external LAN entry: %s", entry)
			}
		})
	}
}
