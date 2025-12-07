# 后量子密码学文件分享系统 - 后端服务器

## 功能

- 用户注册：存储用户名和 Dilithium 公钥
- 获取用户公钥：根据用户ID或用户名获取公钥
- 数据持久化：使用 JSON 文件存储用户数据

## 安装

```bash
cd server
npm install
```

## 运行

```bash
npm start
```

服务器将在 `http://localhost:3000` 启动

## API 接口

### 1. 健康检查
- **GET** `/api/health`
- 返回服务器状态

### 2. 用户注册
- **POST** `/api/auth/register`
- 请求体：
  ```json
  {
    "username": "用户名",
    "email": "邮箱（可选）",
    "password": "密码（可选）",
    "publicKey": "Dilithium 公钥（Base64）",
    "algorithm": "Dilithium-3"
  }
  ```
- 响应：
  ```json
  {
    "success": true,
    "message": "注册成功",
    "userId": "用户ID",
    "username": "用户名",
    "email": "邮箱",
    "publicKeyId": "公钥ID",
    "createdAt": "创建时间"
  }
  ```

### 3. 获取用户公钥
- **GET** `/api/users/:userId/public-key`
- 返回用户的公钥信息

### 4. 根据用户名获取用户信息
- **GET** `/api/users/username/:username`
- 返回用户基本信息（不含公钥）

## 数据存储

用户数据存储在 `server/data/users.json` 文件中。

## 注意事项

- 当前版本使用 JSON 文件存储，适合开发和测试
- 生产环境建议使用数据库（如 MongoDB、PostgreSQL）
- 密码未加密存储（仅用于演示，生产环境必须加密）






