package automation

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"sync"
	"time"

	"golang.org/x/sys/unix"
	"lal/internal/launcher"
)

const startupWait = 5 * time.Second
const bridgeTimeout = 15 * time.Second

type Endpoint struct {
	configPath string
	socketPath string
	lockPath   string
}

func NewEndpoint(configPath string) (*Endpoint, error) {
	dir := fmt.Sprintf("/tmp/lal-mcp-%d", os.Getuid())
	if err := os.Mkdir(dir, 0o700); err != nil && !errors.Is(err, os.ErrExist) {
		return nil, err
	}
	var stat unix.Stat_t
	if err := unix.Lstat(dir, &stat); err != nil {
		return nil, err
	}
	if stat.Mode&unix.S_IFMT != unix.S_IFDIR || stat.Mode&0o777 != 0o700 || stat.Uid != uint32(os.Getuid()) {
		return nil, fmt.Errorf("LAL runtime directory must be private and owned by the current user: %s", dir)
	}
	configPath = canonicalPath(configPath)
	hash := sha256.Sum256([]byte(configPath))
	base := filepath.Join(dir, fmt.Sprintf("%x", hash[:16]))
	return &Endpoint{configPath: configPath, socketPath: base + ".sock", lockPath: base + ".lock"}, nil
}

// Resolve directory aliases even before the configuration exists.
func canonicalPath(path string) string {
	parent := filepath.Dir(path)
	if real, err := filepath.EvalSymlinks(parent); err == nil {
		return filepath.Join(real, filepath.Base(path))
	}
	if parent == path {
		return path
	}
	return filepath.Join(canonicalPath(parent), filepath.Base(path))
}

func (e *Endpoint) tryLock() (*os.File, error) {
	lock, err := os.OpenFile(e.lockPath, os.O_CREATE|os.O_RDWR, 0o600)
	if err != nil {
		return nil, err
	}
	if err := unix.Flock(int(lock.Fd()), unix.LOCK_EX|unix.LOCK_NB); err != nil {
		lock.Close()
		if errors.Is(err, unix.EWOULDBLOCK) {
			return nil, nil
		}
		return nil, err
	}
	return lock, nil
}

func (e *Endpoint) Reserve(ctx context.Context) (*os.File, error) {
	for {
		lock, err := e.tryLock()
		if err != nil || lock != nil {
			return lock, err
		}
		if err := waitForConfig(ctx); err != nil {
			return nil, err
		}
	}
}

func (e *Endpoint) OpenDesktopConfig() *launcher.App {
	return launcher.NewApp(e.configPath)
}

func waitForConfig(ctx context.Context) error {
	timer := time.NewTimer(50 * time.Millisecond)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return fmt.Errorf("LAL configuration is in use: %w", ctx.Err())
	case <-timer.C:
		return nil
	}
}

type request struct {
	Name string          `json:"name"`
	Args json.RawMessage `json:"args"`
}

type response struct {
	Result json.RawMessage `json:"result,omitempty"`
	Error  string          `json:"error,omitempty"`
}

func (e *Endpoint) call(ctx context.Context, ops operations, req request) (json.RawMessage, error) {
	wait, cancel := context.WithTimeout(ctx, startupWait)
	defer cancel()
	dialer := net.Dialer{}
	for {
		if err := wait.Err(); err != nil {
			return nil, err
		}
		lock, err := e.tryLock()
		if err != nil {
			return nil, err
		}
		if lock != nil {
			defer lock.Close()
			return ops.run(launcher.OpenConfig(e.configPath), req)
		}
		conn, err := dialer.DialContext(wait, "unix", e.socketPath)
		if err == nil {
			// A request that reached the desktop may already have been committed.
			// Retry only while establishing the connection.
			return exchange(ctx, conn, req)
		}
		if !errors.Is(err, unix.ENOENT) && !errors.Is(err, unix.ECONNREFUSED) {
			return nil, err
		}
		if err := waitForConfig(wait); err != nil {
			return nil, err
		}
	}
}

func exchange(ctx context.Context, conn net.Conn, req request) (json.RawMessage, error) {
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(bridgeTimeout))
	stop := context.AfterFunc(ctx, func() { conn.Close() })
	defer stop()
	if err := json.NewEncoder(conn).Encode(req); err != nil {
		return nil, err
	}
	var reply response
	if err := json.NewDecoder(conn).Decode(&reply); err != nil {
		return nil, err
	}
	if reply.Error != "" {
		return nil, errors.New(reply.Error)
	}
	return reply.Result, nil
}

// ServeDesktop is called while holding the reservation for the desktop session.
// The returned function drains accepted requests before the lock is released.
func (e *Endpoint) ServeDesktop(app *launcher.App) (func(), error) {
	if err := os.Remove(e.socketPath); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	listener, err := net.Listen("unix", e.socketPath)
	if err != nil {
		return nil, err
	}
	ops := registerTools(nil, nil)
	var active sync.WaitGroup
	done := make(chan struct{})
	go func() {
		defer close(done)
		defer active.Wait()
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			active.Go(func() { serveRequest(conn, ops, app) })
		}
	}()
	return func() { listener.Close(); <-done }, nil
}

func serveRequest(conn net.Conn, ops operations, app *launcher.App) {
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(bridgeTimeout))
	var req request
	if err := json.NewDecoder(io.LimitReader(conn, 16*1024*1024)).Decode(&req); err != nil {
		return
	}
	result, err := ops.run(app, req)
	reply := response{Result: result}
	if err != nil {
		reply.Error = err.Error()
	}
	_ = json.NewEncoder(conn).Encode(reply)
}
