using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadLibrary(string path);

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            var runtime = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Huishi", "runtime-1.0.3537.50");
            Directory.CreateDirectory(runtime);
            var loader = Path.Combine(runtime, "WebView2Loader.dll");
            var bytes = Resource("WebView2Loader.dll");
            if (!File.Exists(loader) || !File.ReadAllBytes(loader).SequenceEqual(bytes))
                File.WriteAllBytes(loader, bytes);
            if (LoadLibrary(loader) == IntPtr.Zero)
                throw new InvalidOperationException("无法载入 WebView2 运行组件。");
            AppDomain.CurrentDomain.AssemblyResolve += (_, args) =>
            {
                string name = new AssemblyName(args.Name).Name;
                if (name == "Microsoft.Web.WebView2.Core" || name == "Microsoft.Web.WebView2.WinForms")
                    return Assembly.Load(Resource(name + ".dll"));
                return null;
            };
            Launch();
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "会拾管理员", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static byte[] Resource(string name)
    {
        using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var output = new MemoryStream())
        {
            if (input == null) throw new InvalidOperationException("桌面工具缺少运行组件。");
            input.CopyTo(output);
            return output.ToArray();
        }
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    private static void Launch()
    {
        Application.Run(new AdminWindow(AppDomain.CurrentDomain.BaseDirectory));
    }
}

internal sealed partial class AdminWindow : Form
{
    private const string Origin = "https://app.huishi.invalid";
    private const string SessionName = "huishi_session";
    private readonly string root;
    private readonly string web;
    private readonly string phpDir;
    private readonly WebView2 view;
    private readonly JavaScriptSerializer json = new JavaScriptSerializer();

    private static readonly HashSet<string> PhpPages = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "index.php", "admin.php", "seller.php", "login.php", "register.php", "logout.php",
        "api/admin.php", "api/cart.php", "api/checkout.php", "api/products.php", "api/product.php",
        "api/payment.php", "api/orders.php", "api/image.php", "api/report.php"
    };

    private static readonly Dictionary<string, string> AssetTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        {".html", "text/html; charset=utf-8"}, {".css", "text/css; charset=utf-8"},
        {".js", "text/javascript; charset=utf-8"}, {".png", "image/png"}, {".jpg", "image/jpeg"},
        {".jpeg", "image/jpeg"}, {".webp", "image/webp"}, {".svg", "image/svg+xml"},
        {".ico", "image/x-icon"}, {".woff2", "font/woff2"}
    };

    internal AdminWindow(string projectRoot)
    {
        root = projectRoot;
        web = Path.Combine(root, "website");
        if (!File.Exists(Path.Combine(web, "admin.php")))
            throw new InvalidOperationException("请把会拾管理员.exe 放在包含 website 的项目根目录。");
        phpDir = FindPhp(root);
        Text = "会拾管理员";
        Width = 1260;
        Height = 850;
        MinimumSize = new System.Drawing.Size(480, 530);
        StartPosition = FormStartPosition.CenterScreen;
        view = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(view);
        Shown += async (shownSender, shownEvent) =>
        {
            try
            {
                UseTestMode();
                if (!await PrepareDatabase()) { Close(); return; }
                var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Huishi", "administrator-profile");
                SelectProfile(ref profile);
                var environment = await CoreWebView2Environment.CreateAsync(null, profile);
                await view.EnsureCoreWebView2Async(environment);
                view.CoreWebView2.Settings.AreDevToolsEnabled = false;
                view.CoreWebView2.AddWebResourceRequestedFilter(Origin + "/*", CoreWebView2WebResourceContext.All);
                view.CoreWebView2.WebResourceRequested += Route;
                view.CoreWebView2.NavigationStarting += (_, e) => { e.Cancel = !IsLocal(e.Uri); };
                view.CoreWebView2.NewWindowRequested += (_, e) => { e.Handled = true; };
                BeforeNavigate();
                view.CoreWebView2.Navigate(Origin + "/admin.php");
            }
            catch (Exception error)
            {
                MessageBox.Show(this, error.Message, "会拾管理员", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        };
    }

    partial void UseTestMode();
    partial void BeforeNavigate();
    partial void SelectProfile(ref string profile);

    private static string FindPhp(string root)
    {
        var candidates = new List<string> { Environment.GetEnvironmentVariable("HUISHI_PHP_DIR"), Path.Combine(root, "php") };
        candidates.AddRange((Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'));
        foreach (var drive in DriveInfo.GetDrives().Where(d => d.DriveType == DriveType.Fixed))
            candidates.Add(Path.Combine(drive.RootDirectory.FullName, @"xampp\php"));
        foreach (var candidate in candidates)
        {
            if (string.IsNullOrWhiteSpace(candidate)) continue;
            string folder = candidate.Trim().Trim('"');
            if (File.Exists(Path.Combine(folder, "php-cgi.exe")) && File.Exists(Path.Combine(folder, "php.exe"))) return folder;
        }
        throw new InvalidOperationException("找不到 PHP CGI。请安装 XAMPP，或将 HUISHI_PHP_DIR 设置为包含 php-cgi.exe 的目录。");
    }

    private async Task<bool> PrepareDatabase()
    {
        var setup = Path.Combine("tools", "desktop", "setup.php");
        var info = await Setup(setup, "probe", null);
        if (info.ContainsKey("message")) throw new InvalidOperationException((string)info["message"]);
        string state = (string)info["state"];
        if (state == "ready") return true;
        bool create = state == "missing";
        string account = AskForAdmin(create);
        if (account == null) return false;
        info = await Setup(setup, create ? "init" : "create-admin", account);
        if (info.ContainsKey("message")) throw new InvalidOperationException((string)info["message"]);
        return (string)info["state"] == "ready";
    }

    private async Task<Dictionary<string, object>> Setup(string path, string mode, string input)
    {
        if (!File.Exists(Path.Combine(root, path))) throw new InvalidOperationException("项目缺少数据库设置脚本。");
        var bytes = input == null ? new byte[0] : Encoding.UTF8.GetBytes(input);
        var result = await RunPhp("php.exe", "-f " + path + " -- " + mode, root, null, bytes);
        return json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(result));
    }

    private string AskForAdmin(bool createDatabase)
    {
        using (var dialog = new Form { Text = "首次设置管理员", Width = 460, Height = 270,
            StartPosition = FormStartPosition.CenterParent, FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false, MinimizeBox = false })
        {
            var note = new Label { Left = 20, Top = 16, Width = 402, Height = 55, Text = createDatabase
                ? "本机还没有 huishi 数据库。继续将建立空库和数据表，并创建你填写的管理员账号。"
                : "数据库已有结构。请创建第一个管理员账号。" };
            var emailLabel = new Label { Text = "登录邮箱", Left = 20, Top = 79, Width = 76 };
            var email = new TextBox { Left = 105, Top = 75, Width = 306, MaxLength = 100 };
            var passLabel = new Label { Text = "登录密码", Left = 20, Top = 117, Width = 76 };
            var password = new TextBox { Left = 105, Top = 113, Width = 306, UseSystemPasswordChar = true, MaxLength = 72 };
            var confirm = new Button { Text = createDatabase ? "建库并创建账号" : "创建账号", Left = 181, Top = 160, Width = 137, DialogResult = DialogResult.OK };
            var cancel = new Button { Text = "取消", Left = 335, Top = 160, Width = 76, DialogResult = DialogResult.Cancel };
            dialog.Controls.AddRange(new Control[] {note, emailLabel, email, passLabel, password, confirm, cancel});
            dialog.AcceptButton = confirm;
            dialog.CancelButton = cancel;
            if (dialog.ShowDialog(this) != DialogResult.OK) return null;
            return json.Serialize(new { email = email.Text, password = password.Text });
        }
    }

    private static bool IsLocal(string value)
    {
        Uri uri;
        return Uri.TryCreate(value, UriKind.Absolute, out uri)
            && uri.Scheme == "https" && uri.Host == "app.huishi.invalid" && uri.IsDefaultPort
            && uri.UserInfo.Length == 0;
    }

    private async void Route(object sender, CoreWebView2WebResourceRequestedEventArgs args)
    {
        var deferral = args.GetDeferral();
        try
        {
            args.Response = await ResponseFor(args.Request);
        }
        catch (Exception)
        {
            args.Response = TextResponse(500, "无法执行请求，请检查 PHP 和数据库配置。");
        }
        finally { deferral.Complete(); }
    }

    private async Task<CoreWebView2WebResourceResponse> ResponseFor(CoreWebView2WebResourceRequest request)
    {
        if (!IsLocal(request.Uri)) return TextResponse(403, "禁止访问。");
        var uri = new Uri(request.Uri);
        string file = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
        if (file.Length == 0) file = "index.php";
        if (file.IndexOfAny(new[] {'\\', ':', '\0'}) >= 0 || file.Split('/').Any(p => p == ".." || p == "."))
            return TextResponse(404, "页面不存在。");

        string fullPath = Path.GetFullPath(Path.Combine(web, file));
        var webPrefix = Path.GetFullPath(web) + Path.DirectorySeparatorChar;
        if (!fullPath.StartsWith(webPrefix, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
            return TextResponse(404, "页面不存在。");

        if (!PhpPages.Contains(file))
        {
            string type;
            if (!AssetTypes.TryGetValue(Path.GetExtension(file), out type)) return TextResponse(404, "页面不存在。");
            return MakeResponse(File.ReadAllBytes(fullPath), 200, "Content-Type: " + type);
        }

        if (request.Method != "GET" && request.Method != "POST")
            return TextResponse(405, "请求方法不支持。");

        byte[] input;
        using (var body = new MemoryStream())
        {
            var content = request.Content;
            if (content != null)
            {
                var buffer = new byte[8192];
                int count;
                while ((count = content.Read(buffer, 0, buffer.Length)) != 0)
                {
                    if (body.Length + count > 18 * 1024 * 1024) return TextResponse(413, "请求内容过大。");
                    body.Write(buffer, 0, count);
                }
            }
            input = body.ToArray();
        }

        var env = new Dictionary<string, string>
        {
            {"REDIRECT_STATUS", "200"}, {"GATEWAY_INTERFACE", "CGI/1.1"}, {"SERVER_PROTOCOL", "HTTP/1.1"},
            {"SERVER_NAME", uri.Host}, {"HTTP_HOST", uri.Host}, {"SERVER_PORT", "443"}, {"HTTPS", "on"},
            {"DOCUMENT_ROOT", "."}, {"SCRIPT_FILENAME", "./" + file}, {"SCRIPT_NAME", "/" + file},
            {"REQUEST_URI", uri.PathAndQuery}, {"QUERY_STRING", uri.Query.TrimStart('?')},
            {"CONTENT_LENGTH", input.Length.ToString()}, {"REQUEST_METHOD", request.Method},
        };
        if (request.Headers.Contains("Content-Type")) env["CONTENT_TYPE"] = request.Headers.GetHeader("Content-Type");
        if (request.Headers.Contains("X-CSRF")) env["HTTP_X_CSRF"] = request.Headers.GetHeader("X-CSRF");
        var cookies = await view.CoreWebView2.CookieManager.GetCookiesAsync(uri.AbsoluteUri);
        env["HTTP_COOKIE"] = string.Join("; ", cookies.Where(c => c.Name == SessionName).Select(c => c.Name + "=" + c.Value));
        var response = await RunPhp("php-cgi.exe", "-d display_errors=0 -d cgi.fix_pathinfo=0", web, env, input);
        return ParseCgi(response);
    }

    private CoreWebView2WebResourceResponse ParseCgi(byte[] response)
    {
        int split = -1;
        for (int i = 0; i + 3 < response.Length && i < 16384; i++)
        {
            if (response[i] == 13 && response[i + 1] == 10 && response[i + 2] == 13 && response[i + 3] == 10)
            { split = i; break; }
        }
        if (split < 0) return TextResponse(502, "PHP 没有返回有效响应。");
        var headers = new List<string>();
        int status = 200;
        bool redirect = false;
        foreach (var line in Encoding.ASCII.GetString(response, 0, split).Split(new[] {"\r\n"}, StringSplitOptions.None))
        {
            int colon = line.IndexOf(':');
            if (colon <= 0) continue;
            string name = line.Substring(0, colon);
            string value = line.Substring(colon + 1).Trim();
            if (name.Equals("Status", StringComparison.OrdinalIgnoreCase))
            {
                int.TryParse(value.Split(' ')[0], out status);
                continue;
            }
            if (name.Equals("Set-Cookie", StringComparison.OrdinalIgnoreCase))
            {
                ApplySessionCookie(value);
                continue;
            }
            if (name.Equals("Location", StringComparison.OrdinalIgnoreCase)) redirect = true;
            headers.Add(line);
        }
        if (redirect && status == 200) status = 302;
        if (status < 200 || status > 599) status = 502;
        using (var stream = new MemoryStream(response, split + 4, response.Length - split - 4))
            return MakeResponse(stream.ToArray(), status, string.Join("\r\n", headers));
    }

    private void ApplySessionCookie(string value)
    {
        var attributes = value.Split(';');
        string prefix = SessionName + "=";
        if (!attributes[0].StartsWith(prefix, StringComparison.Ordinal)) return;
        var manager = view.CoreWebView2.CookieManager;
        var cookie = manager.CreateCookie(SessionName, attributes[0].Substring(prefix.Length),
            "app.huishi.invalid", "/");
        cookie.IsHttpOnly = true;
        cookie.IsSecure = true;
        cookie.SameSite = CoreWebView2CookieSameSiteKind.Lax;
        if (cookie.Value == "deleted" || attributes.Any(a => a.Trim().Equals("Max-Age=0", StringComparison.OrdinalIgnoreCase)))
            manager.DeleteCookie(cookie);
        else manager.AddOrUpdateCookie(cookie);
    }

    private CoreWebView2WebResourceResponse TextResponse(int status, string message)
    {
        return MakeResponse(Encoding.UTF8.GetBytes(message), status, "Content-Type: text/plain; charset=utf-8");
    }

    private CoreWebView2WebResourceResponse MakeResponse(byte[] payload, int status, string headers)
    {
        return view.CoreWebView2.Environment.CreateWebResourceResponse(
            new MemoryStream(payload, false), status, ((System.Net.HttpStatusCode)status).ToString(), headers);
    }

    private async Task<byte[]> RunPhp(string binary, string arguments, string directory,
        Dictionary<string, string> variables, byte[] input)
    {
        var start = new ProcessStartInfo(Path.Combine(phpDir, binary), arguments)
        {
            WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
        };
        if (variables != null)
            foreach (var pair in variables) start.EnvironmentVariables[pair.Key] = pair.Value;

        using (var process = Process.Start(start))
        using (var buffer = new MemoryStream())
        {
            var output = process.StandardOutput.BaseStream.CopyToAsync(buffer);
            var errors = process.StandardError.ReadToEndAsync();
            var sent = Task.Run(async () =>
            {
                using (var stdin = process.StandardInput.BaseStream)
                    await stdin.WriteAsync(input, 0, input.Length);
            });
            bool exited = await Task.Run(() => process.WaitForExit(30000));
            if (!exited)
            {
                process.Kill();
                throw new TimeoutException("PHP 执行超时。");
            }
            await Task.WhenAll(sent, output, errors);
            if (buffer.Length == 0) throw new InvalidOperationException("PHP 未返回内容。");
            return buffer.ToArray();
        }
    }
}
