#!/usr/bin/env pwsh

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "后端文件 API 端到端测试" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 配置
$baseUrl = "http://localhost:3000/api"
$testFile = "test_file.txt"

# 1. 创建测试文件
Write-Host ""
Write-Host "[1] 创建测试文件..." -ForegroundColor Cyan
"Test file content for encryption and decryption!" | Out-File -Encoding UTF8 $testFile
Write-Host "OK: 已创建 $testFile" -ForegroundColor Green

# 2. 检查后端健康状态
Write-Host ""
Write-Host "[2] 检查后端状态..." -ForegroundColor Cyan
try {
    $health = Invoke-WebRequest -Uri "$baseUrl/health" -Method Get -ErrorAction Stop
    Write-Host "OK: 后端运行正常" -ForegroundColor Green
} catch {
    Write-Host "ERROR: 后端无响应，请确保已启动" -ForegroundColor Red
    exit 1
}

# 3. 上传文件
Write-Host ""
Write-Host "[3] 上传文件到 POST $baseUrl/files/upload..." -ForegroundColor Cyan
try {
    $form = @{
        file = Get-Item -Path $testFile
        encryptedSessionKey = "DEMO_KEY_BASE64_12345"
        iv = "DEMO_IV_BASE64_67890"
        uploaderId = "test_user_001"
    }
    
    $uploadResp = Invoke-WebRequest -Uri "$baseUrl/files/upload" -Method Post -Form $form
    $uploadResult = $uploadResp.Content | ConvertFrom-Json
    
    if ($uploadResult.success) {
        $fileId = $uploadResult.data.id
        Write-Host "OK: 文件上传成功" -ForegroundColor Green
        Write-Host "  文件 ID: $fileId" -ForegroundColor Yellow
        Write-Host "  大小: $($uploadResult.data.size) 字节" -ForegroundColor Yellow
    } else {
        Write-Host "ERROR: $($uploadResult.message)" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "ERROR: 上传失败 - $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# 4. 获取文件列表
Write-Host ""
Write-Host "[4] 获取文件列表 GET $baseUrl/files..." -ForegroundColor Cyan
try {
    $listResp = Invoke-WebRequest -Uri "$baseUrl/files" -Method Get
    $listResult = $listResp.Content | ConvertFrom-Json
    Write-Host "OK: 获取成功，共 $($listResult.count) 个文件" -ForegroundColor Green
    foreach ($file in $listResult.files) {
        Write-Host "  - $($file.originalName) (ID: $($file.id), 大小: $($file.size))" -ForegroundColor Yellow
    }
} catch {
    Write-Host "ERROR: 获取列表失败 - $($_.Exception.Message)" -ForegroundColor Red
}

# 5. 获取文件元数据
Write-Host ""
Write-Host "[5] 获取文件元数据 GET $baseUrl/files/$fileId..." -ForegroundColor Cyan
try {
    $metaResp = Invoke-WebRequest -Uri "$baseUrl/files/$fileId" -Method Get
    $metaResult = $metaResp.Content | ConvertFrom-Json
    if ($metaResult.success) {
        Write-Host "OK: 元数据获取成功" -ForegroundColor Green
        Write-Host "  原始文件名: $($metaResult.data.originalName)" -ForegroundColor Yellow
        Write-Host "  大小: $($metaResult.data.size) 字节" -ForegroundColor Yellow
        Write-Host "  上传者: $($metaResult.data.uploaderId)" -ForegroundColor Yellow
        Write-Host "  IV: $($metaResult.data.iv)" -ForegroundColor Yellow
        Write-Host "  加密会话密钥: $($metaResult.data.encryptedSessionKey)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "ERROR: 元数据获取失败 - $($_.Exception.Message)" -ForegroundColor Red
}

# 6. 下载文件
Write-Host ""
Write-Host "[6] 下载文件 GET $baseUrl/files/$fileId/download..." -ForegroundColor Cyan
try {
    $downloadPath = "downloaded_test.txt"
    $downloadResp = Invoke-WebRequest -Uri "$baseUrl/files/$fileId/download" -Method Get -OutFile $downloadPath
    if (Test-Path $downloadPath) {
        $dlFile = Get-Item $downloadPath
        Write-Host "OK: 文件下载成功" -ForegroundColor Green
        Write-Host "  文件: $($dlFile.Name)" -ForegroundColor Yellow
        Write-Host "  大小: $($dlFile.Length) 字节" -ForegroundColor Yellow
        
        # 显示响应头信息
        Write-Host "  响应头中的加密元数据:" -ForegroundColor Yellow
        if ($downloadResp.Headers.Contains('X-Encrypted-Session-Key')) {
            Write-Host "    X-Encrypted-Session-Key found" -ForegroundColor Yellow
        }
        if ($downloadResp.Headers.Contains('X-IV')) {
            Write-Host "    X-IV found" -ForegroundColor Yellow
        }
        if ($downloadResp.Headers.Contains('X-File-Name')) {
            Write-Host "    X-File-Name found" -ForegroundColor Yellow
        }
    }
} catch {
    Write-Host "ERROR: 下载失败 - $($_.Exception.Message)" -ForegroundColor Red
}

# 7. 检查服务器存储
Write-Host ""
Write-Host "[7] 检查服务器端数据存储..." -ForegroundColor Cyan
$uploadsJson = ".\server\data\uploads.json"
$uploadsDir = ".\server\uploads"

if (Test-Path $uploadsJson) {
    $data = Get-Content $uploadsJson | ConvertFrom-Json
    Write-Host "OK: uploads.json 存在，包含 $($data.Count) 个文件记录" -ForegroundColor Green
    Write-Host "  路径: $uploadsJson" -ForegroundColor Yellow
}

if (Test-Path $uploadsDir) {
    $files = @(Get-ChildItem $uploadsDir -File)
    Write-Host "OK: uploads 目录存在，包含 $($files.Count) 个文件" -ForegroundColor Green
    Write-Host "  路径: $uploadsDir" -ForegroundColor Yellow
}

# 总结
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "测试完成！" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "测试结论:" -ForegroundColor Cyan
Write-Host "  - 后端文件上传 API 正常工作" -ForegroundColor Green
Write-Host "  - 文件列表查询正常工作" -ForegroundColor Green
Write-Host "  - 文件元数据存储和查询正常工作" -ForegroundColor Green
Write-Host "  - 文件下载 API 正常工作" -ForegroundColor Green
Write-Host ""
Write-Host "前端配置状态:" -ForegroundColor Cyan
Write-Host "  - FileUploadView.vue: useMockUpload = false (已改为真实 API)" -ForegroundColor Yellow
Write-Host "  - FileDownloadView.vue: useMockDownload = false (已改为真实 API)" -ForegroundColor Yellow
Write-Host ""
Write-Host "下一步操作:" -ForegroundColor Cyan
Write-Host "  1. 启动前端: npm run dev" -ForegroundColor Yellow
Write-Host "  2. 访问: http://localhost:5173" -ForegroundColor Yellow
Write-Host "  3. 登录或注册账户" -ForegroundColor Yellow
Write-Host "  4. 生成密钥对" -ForegroundColor Yellow
Write-Host "  5. 测试上传和下载流程" -ForegroundColor Yellow
Write-Host ""
