package launcher

import (
	"cmp"
	"errors"
	"slices"
	"strings"
)

// OpenConfig loads project configuration for a short-lived headless operation.
// Its caller owns the cross-process lock. Reads can load older versions in memory.
func OpenConfig(path string) *App {
	return &App{serviceManager: newServiceManager(path, false)}
}

func ConfigError(app *App) error {
	if app.configWarn != "" {
		return errors.New(app.configWarn)
	}
	return nil
}

type ProjectConfig struct {
	Projects   []Service `json:"projects"`
	Workspaces []string  `json:"workspaces"`
}

func ListProjectConfig(app *App) ProjectConfig {
	app.mu.RLock()
	defer app.mu.RUnlock()
	projects := append([]Service{}, app.services...)
	slices.SortStableFunc(projects, func(a, b Service) int {
		return cmp.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
	})
	return ProjectConfig{Projects: projects, Workspaces: app.workspaceNamesLocked()}
}

// PatchProject applies an edit to the latest saved fields under the manager lock.
func PatchProject(app *App, id string, edit func(*ServiceInput) error) (Service, error) {
	view, err := app.updateService(id, func(s Service) (ServiceInput, error) {
		input := ServiceInput{
			Name: s.Name, Module: s.Module, Category: s.Category, Directory: s.Directory,
			Workspace: s.Workspace, Command: s.Command, URL: s.URL, CleanCommand: s.CleanCommand,
			CleanPaths: s.CleanPaths, CleanTargets: s.CleanTargets,
			LaunchTargets: s.LaunchTargets, ReleaseCommand: s.ReleaseCommand, LaunchMode: s.LaunchMode,
			BuildCommand: s.BuildCommand, BuildBeforeLaunch: s.BuildBeforeLaunch,
			BuildProfiles: s.BuildProfiles, BuildMatrix: s.BuildMatrix,
		}
		err := edit(&input)
		return input, err
	})
	return view.Service, err
}
