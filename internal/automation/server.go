package automation

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"lal/internal/launcher"
)

type operations map[string]func(*launcher.App, json.RawMessage) (any, error)
type route func(context.Context, operations, request) (json.RawMessage, error)

func (e *Endpoint) RunMCP(ctx context.Context) error {
	return e.newServer().Run(ctx, &mcp.StdioTransport{})
}

func (e *Endpoint) newServer() *mcp.Server {
	server := mcp.NewServer(&mcp.Implementation{Name: "lal", Version: "1.0.0"}, &mcp.ServerOptions{
		Instructions: "Manage local LAL project configuration. List projects for saved IDs, and detect project metadata before importing a directory. Configuration tools save settings without running project commands.",
	})
	registerTools(server, e.call)
	return server
}

func (ops operations) run(app *launcher.App, req request) (json.RawMessage, error) {
	handler, ok := ops[req.Name]
	if !ok {
		return nil, fmt.Errorf("unknown LAL operation %q", req.Name)
	}
	if err := launcher.ConfigError(app); err != nil {
		return nil, err
	}
	result, err := handler(app, req.Args)
	if err != nil {
		return nil, err
	}
	return json.Marshal(result)
}

func addTool[In, Out any](server *mcp.Server, call route, ops operations, tool mcp.Tool, handler func(*launcher.App, In) (Out, error)) {
	ops[tool.Name] = func(app *launcher.App, args json.RawMessage) (any, error) {
		var in In
		if err := json.Unmarshal(args, &in); err != nil {
			return nil, err
		}
		return handler(app, in)
	}
	if server == nil {
		return
	}
	mcp.AddTool(server, &tool, func(ctx context.Context, _ *mcp.CallToolRequest, input In) (*mcp.CallToolResult, any, error) {
		args, err := json.Marshal(input)
		if err != nil {
			return nil, nil, err
		}
		result, err := call(ctx, ops, request{Name: tool.Name, Args: args})
		return nil, result, err
	})
}

func tool(name, description string, readOnly, destructive, idempotent bool) mcp.Tool {
	return mcp.Tool{Name: "lal_" + name, Description: description, Annotations: &mcp.ToolAnnotations{
		ReadOnlyHint: readOnly, DestructiveHint: new(destructive), IdempotentHint: idempotent, OpenWorldHint: new(false),
	}}
}
