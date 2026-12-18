// TrendHacker.exe — локальное приложение: открывает карту профессий в отдельном окне
// и работает как маленький сервер, который забирает живые заказы с открытых API
// (Freelancer.com, Reddit) — браузер сам не может обращаться к чужим сайтам.
package main

import (
	_ "embed"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

//go:embed app.html
var page []byte

const port = "47811"

var (
	flBase = env("TH_FL_BASE", "https://www.freelancer.com")
	rdBase = env("TH_RD_BASE", "https://www.reddit.com")
	client = &http.Client{Timeout: 20 * time.Second}
	mu     sync.Mutex
	cache  = map[string]cached{}
	last   = time.Now()
	subs   = map[string]bool{"HireAnEditor": true, "forhire": true, "VideoEditingRequests": true, "editors": true, "jobbit": true, "slavelabour": true}
	idRe   = regexp.MustCompile(`^[0-9]{1,12}$`)
)

type cached struct {
	at   time.Time
	code int
	body []byte
}

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}


// fetch с кэшем на 45 секунд, чтобы не нагружать чужие сервисы.
func fetch(u string) (int, []byte) {
	mu.Lock()
	if c, ok := cache[u]; ok && time.Since(c.at) < 45*time.Second {
		mu.Unlock()
		return c.code, c.body
	}
	mu.Unlock()
	req, _ := http.NewRequest("GET", u, nil)
	req.Header.Set("User-Agent", "TrendHacker/1.0 (personal job radar)")
	req.Header.Set("Accept", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return 502, []byte(`{"error":"network","detail":` + quote(err.Error()) + `}`)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if resp.StatusCode == 200 {
		mu.Lock()
		cache[u] = cached{time.Now(), 200, b}
		mu.Unlock()
	}
	return resp.StatusCode, b
}

func quote(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `"`, `\"`, "\n", " ")
	return `"` + r.Replace(s) + `"`
}

func send(w http.ResponseWriter, code int, b []byte) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	w.Write(b)
}

func main() {
	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		// Скорее всего, приложение уже запущено — просто открываем окно.
		open("http://127.0.0.1:" + port + "/")
		return
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		last = time.Now()
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(page)
	})
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		last = time.Now()
		send(w, 200, []byte(`{"ok":true,"app":"trendhacker"}`))
	})
	// Активные проекты Freelancer.com по ключевым словам.
	mux.HandleFunc("/api/fl/active", func(w http.ResponseWriter, r *http.Request) {
		last = time.Now()
		q := strings.TrimSpace(r.URL.Query().Get("q"))
		if len(q) > 80 {
			q = q[:80]
		}
		v := url.Values{}
		v.Set("query", q)
		v.Set("limit", "50")
		v.Set("job_details", "true")
		v.Set("user_details", "true")
		v.Set("user_country_details", "true")
		v.Set("full_description", "false")
		v.Set("sort_field", "time_updated")
		code, b := fetch(flBase + "/api/projects/0.1/projects/active/?" + v.Encode())
		send(w, code, b)
	})
	// Текущий статус уже виденных проектов (открыт, исполнитель выбран, закрыт).
	mux.HandleFunc("/api/fl/projects", func(w http.ResponseWriter, r *http.Request) {
		last = time.Now()
		v := url.Values{}
		n := 0
		for _, id := range strings.Split(r.URL.Query().Get("ids"), ",") {
			if idRe.MatchString(id) && n < 100 {
				v.Add("projects[]", id)
				n++
			}
		}
		if n == 0 {
			send(w, 400, []byte(`{"error":"no ids"}`))
			return
		}
		v.Set("job_details", "true")
		code, b := fetch(flBase + "/api/projects/0.1/projects/?" + v.Encode())
		send(w, code, b)
	})
	// Свежие посты из сабреддитов, где ищут монтажёров.
	mux.HandleFunc("/api/reddit", func(w http.ResponseWriter, r *http.Request) {
		last = time.Now()
		s := r.URL.Query().Get("sub")
		if !subs[s] {
			send(w, 400, []byte(`{"error":"sub"}`))
			return
		}
		code, b := fetch(rdBase + "/r/" + s + "/new.json?limit=50&raw_json=1")
		send(w, code, b)
	})
	srv := &http.Server{Handler: mux}
	go srv.Serve(ln)
	// Сервер сам выключается через 20 минут без запросов (окно закрыто).
	go func() {
		for range time.Tick(time.Minute) {
			if time.Since(last) > 20*time.Minute {
				os.Exit(0)
			}
		}
	}()
	if os.Getenv("TH_NO_BROWSER") == "" {
		open("http://127.0.0.1:" + port + "/")
	}
	select {}
}

func run(name string, args ...string) bool {
	cmd := exec.Command(name, args...)
	cmd.SysProcAttr = hidden()
	return cmd.Run() == nil
}

func open(u string) {
	if os.PathSeparator != '\\' {
		println("open " + u)
		return
	}
	for _, p := range []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("ProgramFiles"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), `Google\Chrome\Application\chrome.exe`),
		filepath.Join(os.Getenv("LOCALAPPDATA"), `Google\Chrome\Application\chrome.exe`),
	} {
		if _, err := os.Stat(p); err == nil {
			if exec.Command(p, "--app="+u, "--window-size=1440,900").Start() == nil {
				return
			}
		}
	}
	if run("cmd", "/c", "start", "", "msedge", "--app="+u) {
		return
	}
	if run("rundll32", "url.dll,FileProtocolHandler", u) {
		return
	}
	msg("Не удалось открыть браузер. Открой вручную адрес:\n" + u)
}
