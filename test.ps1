Write-Host "========================================" -ForegroundColor Cyan
Write-Host "后端文件 API 端到端测试" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

$baseUrl = "http://localhost:3000/api"
$testFile = "test_file.txt"

Write-Host ""
Write-Host "[1] 创建测试文件..." -ForegroundColor Cyan
"Test file content for encryption!" | Out-File -Encoding UTF8 $testFile
Write-Host "OK: 已创建" -ForegroundColor Green

Write-Host ""
Write-Host "[2] 检查后端..." -ForegroundColor Cyan
try {
    $health = Invoke-WebRequest -Uri "$baseUrl/health" -Method Get -ErrorAction Stop
    Write-Host "OK: 后端运行正常" -ForegroundColor Green
} catch {
    Write-Host "ERROR: 后端无响应" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[3] 上传文件..." -ForegroundColor Cyan
try {
    $form = @{
        file = Get-Item -Path $testFile
        encryptedSessionKey = "DEMO_KEY_BASE64"
        iv = "DEMO_IV_BASE64"
        uploaderId = "test_user_001"
    }
    
    $uploadResp = Invoke-WebRequest -Uri "$baseUrl/files/upload" -Method Post -Form $form
    $uploadResult = $uploadResp.Content | ConvertFrom-Json
    
    if ($uploadResult.success) {
        $fileId = $uploadResult.data.id
        Write-Host "OK: 上传成功" -ForegroundColor Green
        Write-Host "  文件ID: $fileId" -ForegroundColor Yellow
        Write-Host "  大小: $($uploadResult.data.size) 字节" -ForegroundColor Yellow
    } else {
        Write-Host "ERROR: $($uploadResult.message)" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[4] 获取文件列表..." -ForegroundColor Cyan
try {
    $listResp = Invoke-WebRequest -Uri "$baseUrl/files" -Method Get
    $listResult = $listResp.Content | ConvertFrom-Json
    Write-Host "OK: 共 $($listResult.count) 个文件" -ForegroundColor Green
    foreach ($file in $listResult.files) {
        Write-Host "  - $($file.originalName)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
Write-Host "[5] 获取元数据..." -ForegroundColor Cyan
try {
    $metaResp = Invoke-WebRequest -Uri "$baseUrl/files/$fileId" -Method Get
    $metaResult = $metaResp.Content | ConvertFrom-Json
    Write-Host "OK: 元数据获取成功" -ForegroundColor Green
    Write-Host "  文件名: $($metaResult.data.originalName)" -ForegroundColor Yellow
    Write-Host "  上传者: $($metaResult.data.uploaderId)" -ForegroundColor Yellow
} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
Write-Host "[6] 下载文件..." -ForegroundColor Cyan
try {
    $downloadPath = "downloaded_test.txt"
    $downloadResp = Invoke-WebRequest -Uri "$baseUrl/files/$fileId/download" -Method Get -OutFile $downloadPath
    if (Test-Path $downloadPath) {
        $dlFile = Get-Item $downloadPath
        Write-Host "OK: 下载成功" -ForegroundColor Green
        Write-Host "  文件: $($dlFile.Name)" -ForegroundColor Yellow
        Write-Host "  大小: $($dlFile.Length) 字节" -ForegroundColor Yellow
    }
} catch {
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
Write-Host "[7] 检查服务器存储..." -ForegroundColor Cyan
$uploadsJson = ".\server\data\uploads.json"
$uploadsDir = ".\server\uploads"

if (Test-Path $uploadsJson) {
    Write-Host "OK: uploads.json 存在" -ForegroundColor Green
}
if (Test-Path $uploadsDir) {
    $files = @(Get-ChildItem $uploadsDir -File)
    Write-Host "OK: uploads 目录有 $($files.Count) 个文件" -ForegroundColor Green
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "测试完成!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
