param([switch]$NoBrowser)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($PSScriptRoot)+[IO.Path]::DirectorySeparatorChar
$port=5173
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$port)
try{$listener.Start()}catch{$port=5174;$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$port);try{$listener.Start()}catch{Write-Error "Could not start the local game server on port 5173 or 5174. Close another local server and try again.";exit 1}}
$url="http://127.0.0.1:$port/"
Write-Host "Five Night's At TClark's is running at $url"
Write-Host "Keep this window open. Press Ctrl+C to stop the local server."
if(-not $NoBrowser){Start-Process $url}
$types=@{".html"="text/html; charset=utf-8";".css"="text/css; charset=utf-8";".js"="text/javascript; charset=utf-8";".json"="application/json";".jpg"="image/jpeg";".jpeg"="image/jpeg";".mp3"="audio/mpeg";".mp4"="video/mp4";".svg"="image/svg+xml";".ico"="image/x-icon"}
try{
 while($true){
  $client=$listener.AcceptTcpClient()
  try{
   $stream=$client.GetStream();$reader=[IO.StreamReader]::new($stream,[Text.Encoding]::ASCII,$false,1024,$true)
   $request=$reader.ReadLine();if([string]::IsNullOrWhiteSpace($request)){$client.Close();continue}
   $parts=$request.Split(' ');$method=$parts[0];$rel=[Uri]::UnescapeDataString(([Uri]("http://localhost"+$parts[1])).AbsolutePath.TrimStart('/'))
   while(-not [string]::IsNullOrEmpty($reader.ReadLine())){}
   if([string]::IsNullOrWhiteSpace($rel)){$rel="index.html"}
   $path=[IO.Path]::GetFullPath((Join-Path $root $rel));$body=[byte[]]@();$status="200 OK";$type="application/octet-stream"
   if(-not $path.StartsWith($root,[StringComparison]::OrdinalIgnoreCase)-or-not(Test-Path -LiteralPath $path -PathType Leaf)){$status="404 Not Found";$body=[Text.Encoding]::UTF8.GetBytes("Not found")}
   else{
    $ext=[IO.Path]::GetExtension($path).ToLowerInvariant();if($types.ContainsKey($ext)){$type=$types[$ext]}
    $body=[IO.File]::ReadAllBytes($path)
    if(($ext -eq ".jpg" -or $ext -eq ".jpeg") -and $body.Length -ge 12){if([Text.Encoding]::ASCII.GetString($body,0,4) -eq "RIFF" -and [Text.Encoding]::ASCII.GetString($body,8,4) -eq "WEBP"){$type="image/webp"}}
   }
   $length=$body.Length;$nl=[string][char]13+[char]10;$header="HTTP/1.1 $status$nl"+"Content-Type: $type$nl"+"Content-Length: $length$nl"+"Cache-Control: no-store$nl"+"Connection: close$nl$nl";$head=[Text.Encoding]::ASCII.GetBytes($header);$stream.Write($head,0,$head.Length)
   if($method -ne "HEAD" -and $length -gt 0){$stream.Write($body,0,$length)}
   $reader.Dispose();$client.Close()
  }catch{try{$client.Close()}catch{}}
 }
}finally{$listener.Stop()}
