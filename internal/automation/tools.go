package automation

import (
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"lal/internal/launcher"
)

type workspaceInput struct {
	projectID
	Workspace string `json:"workspace" jsonschema:"Workspace name, or empty to unassign the project"`
}

type defaultsInput struct {
	projectID
	TargetIDs []string `json:"targetIds" jsonschema:"IDs from the project's launchTargets. Pass [] to clear the default selection"`
}

type previewInput struct {
	projectID
	Selection launcher.BuildSelection `json:"selection" jsonschema:"Selected option IDs for system, distribution, language and advertising"`
}

type savedResult struct {
	Saved bool `json:"saved"`
}

type deleteResult struct {
	DeletedID string `json:"deletedId"`
}

func registerTools(server *mcp.Server, call route) operations {
	ops := make(operations)
	addTool(server, call, ops, tool("list_projects", "List LAL's saved project configurations, project IDs, and Workspaces.", true, false, true),
		func(app *launcher.App, _ struct{}) (launcher.ProjectConfig, error) {
			return launcher.ListProjectConfig(app), nil
		})
	addTool(server, call, ops, tool("detect_project", "Read project metadata such as package.json and .lal.json and preview the detected configuration without saving it.", true, false, true), detectProject)
	addTool(server, call, ops, tool("create_project", "Detect and register a local service, Monorepo, or game. Use settings for explicit overrides.", false, false, false), createProject)
	addTool(server, call, ops, tool("update_project", "Patch selected settings of a saved project, including launch targets and game build configuration. For a Workspace-only change use lal_move_project.", false, true, true), updateProject)
	addTool(server, call, ops, tool("delete_project", "Remove a stopped project's registration from LAL. Project files stay on disk.", false, true, true),
		func(app *launcher.App, input projectID) (deleteResult, error) {
			return deleteResult{DeletedID: input.ID}, app.DeleteService(input.ID)
		})
	addTool(server, call, ops, tool("move_project", "Change the project's Workspace membership, including while it is running.", false, true, true),
		func(app *launcher.App, input workspaceInput) (launcher.Service, error) {
			view, err := app.SetServiceWorkspace(input.ID, input.Workspace)
			return view.Service, err
		})
	addTool(server, call, ops, tool("save_workspace_layout", "Replace the complete Workspace catalog and all memberships atomically. Supply every project ID as an assignments key, with an empty string for unassigned projects.", false, true, true),
		func(app *launcher.App, input launcher.WorkspaceLayout) (savedResult, error) {
			err := app.SaveWorkspaceLayout(input)
			return savedResult{Saved: err == nil}, err
		})
	addTool(server, call, ops, tool("set_default_launch_targets", "Set the Monorepo processes selected on the next default launch. Can be called while the project is running.", false, true, true),
		func(app *launcher.App, input defaultsInput) (launcher.Service, error) {
			view, err := app.SetDefaultLaunchTargets(input.ID, input.TargetIDs)
			return view.Service, err
		})
	addTool(server, call, ops, tool("preview_game_build", "Preview the command and output directory for a game's build matrix selection without executing it.", true, false, true),
		func(app *launcher.App, input previewInput) (launcher.BuildPreview, error) {
			return app.PreviewGameBuild(input.ID, input.Selection)
		})
	return ops
}
