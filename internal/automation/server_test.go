package automation

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"lal/internal/launcher"
)

func TestMCPUsesSameConfigWithDesktopOpenOrClosed(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
	defer cancel()
	root := t.TempDir()
	configPath := filepath.Join(root, "config", "config.json")
	endpoint, err := NewEndpoint(configPath)
	if err != nil {
		t.Fatal(err)
	}
	serverTransport, clientTransport := mcp.NewInMemoryTransports()
	server, err := endpoint.newServer().Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	client := mcp.NewClient(&mcp.Implementation{Name: "lal-test"}, nil)
	session, err := client.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer session.Close()

	var list launcher.ProjectConfig
	callTool(t, ctx, session, "list_projects", map[string]any{}, &list)
	if len(list.Projects) != 0 {
		t.Fatalf("expected an empty catalog, got %+v", list)
	}
	if _, err := os.Stat(configPath); !os.IsNotExist(err) {
		t.Fatalf("listing must not create a config file: %v", err)
	}

	manifest := `{"launchTargets":[{"id":"web","name":"Web","command":"exit 0","default":true}]}`
	if err := os.WriteFile(filepath.Join(root, ".lal.json"), []byte(manifest), 0o600); err != nil {
		t.Fatal(err)
	}
	var detection launcher.ProjectDetection
	callTool(t, ctx, session, "detect_project", map[string]any{"directory": root}, &detection)
	if len(detection.LaunchTargets) != 1 {
		t.Fatalf("manifest launch target was not detected: %+v", detection)
	}
	var created createResult
	callTool(t, ctx, session, "create_project", map[string]any{"directory": root,
		"settings": map[string]any{"name": "Example", "workspace": "Studio"}}, &created)
	id := created.Project.ID
	if id == "" || created.Project.Name != "Example" || created.Project.Category != "monorepo" {
		t.Fatalf("unexpected registration: %+v", created)
	}

	lock, err := endpoint.Reserve(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Close()
	desktop := endpoint.OpenDesktopConfig()
	stop, err := endpoint.ServeDesktop(desktop)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	var patched launcher.Service
	callTool(t, ctx, session, "update_project", map[string]any{"id": id,
		"settings": map[string]any{"url": "http://localhost:7777"}}, &patched)
	if patched.URL != "http://localhost:7777" || patched.Workspace != "Studio" || len(patched.LaunchTargets) != 1 {
		t.Fatalf("patch lost project settings: %+v", patched)
	}
	callTool(t, ctx, session, "set_default_launch_targets", map[string]any{"id": id, "targetIds": []string{}}, &patched)
	current := launcher.ListProjectConfig(desktop).Projects[0]
	if current.LaunchTargets[0].Default || current.URL != patched.URL {
		t.Fatalf("desktop manager missed MCP changes: %+v", current)
	}
	if _, err := desktop.SetServiceWorkspace(id, "New Studio"); err != nil {
		t.Fatal(err)
	}
	callTool(t, ctx, session, "list_projects", map[string]any{}, &list)
	if list.Projects[0].Workspace != "New Studio" {
		t.Fatalf("MCP missed desktop changes: %+v", list)
	}

	stop()
	lock.Close()
	var deleted deleteResult
	callTool(t, ctx, session, "delete_project", map[string]any{"id": id}, &deleted)
	callTool(t, ctx, session, "list_projects", map[string]any{}, &list)
	if deleted.DeletedID != id || len(list.Projects) != 0 {
		t.Fatalf("failed to remove registration: %+v, %+v", deleted, list)
	}
	if _, err := os.Stat(filepath.Join(root, ".lal.json")); err != nil {
		t.Fatalf("project files must remain on disk: %v", err)
	}
}

func TestMCPRefusesToWriteInvalidConfig(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.json")
	broken := `{"version":999}`
	if err := os.WriteFile(path, []byte(broken), 0o600); err != nil {
		t.Fatal(err)
	}
	endpoint, err := NewEndpoint(path)
	if err != nil {
		t.Fatal(err)
	}
	_, err = endpoint.call(t.Context(), registerTools(nil, nil), request{
		Name: "lal_save_workspace_layout", Args: json.RawMessage(`{"workspaces":[],"assignments":{}}`),
	})
	if err == nil {
		t.Fatal("mutation unexpectedly accepted an unsupported config version")
	}
	if content, err := os.ReadFile(path); err != nil || string(content) != broken {
		t.Fatalf("invalid config was modified: %q, %v", content, err)
	}
}

func callTool(t *testing.T, ctx context.Context, session *mcp.ClientSession, name string, args map[string]any, output any) {
	t.Helper()
	result, err := session.CallTool(ctx, &mcp.CallToolParams{Name: "lal_" + name, Arguments: args})
	if err != nil {
		t.Fatalf("%s: %v", name, err)
	}
	if result.IsError {
		t.Fatalf("%s: %+v", name, result.Content[0])
	}
	data, err := json.Marshal(result.StructuredContent)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(data, output); err != nil {
		t.Fatalf("%s: %v (%s)", name, err, data)
	}
}
