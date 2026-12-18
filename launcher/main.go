// TrendHacker.exe — открывает встроенную карту профессий в отдельном окне браузера.
package main

import (
	_ "embed"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

//go:embed app.html
var page []byte

func msg(text string) {
	u := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString("Trend Hacker")
	u.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x40)
}

func run(name string, args ...string) bool {
	cmd := exec.Command(name, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	return cmd.Run() == nil
}

func main() {
	// Файл кладём в локальную папку пользователя: там нет ограничений на запись.
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base = os.TempDir()
	}
	dir := filepath.Join(base, "TrendHacker")
	_ = os.MkdirAll(dir, 0o755)
	f := filepath.Join(dir, "trend_hacker.html")
	if err := os.WriteFile(f, page, 0o644); err != nil {
		msg("Не удалось записать файл:\n" + err.Error())
		return
	}
	url := "file:///" + strings.ReplaceAll(f, "\\", "/")

	// 1) Отдельное окно Edge (есть в каждой Windows 10/11).
	for _, p := range []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("LOCALAPPDATA"), `Google\Chrome\Application\chrome.exe`),
	} {
		if _, err := os.Stat(p); err == nil {
			if exec.Command(p, "--app="+url, "--window-size=1440,900").Start() == nil {
				return
			}
		}
	}
	// 2) Через «start» — Windows сама найдёт Edge.
	if run("cmd", "/c", "start", "", "msedge", "--app="+url) {
		return
	}
	// 3) Браузер по умолчанию.
	if run("cmd", "/c", "start", "", f) {
		return
	}
	msg("Не удалось открыть браузер. Открой вручную файл:\n" + f)
}
