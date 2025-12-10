/**
 * 后量子密码学密钥生成工具
 * 使用真正的 Kyber-1024 后量子加密算法 (kyber-crystals库)
 */

import { kyber } from 'kyber-crystals';

// ==================== 工具函数 ====================

/**
 * 生成随机字符串（用于密钥ID等）
 * @param {number} length 长度
 * @returns {string} 随机字符串
 */
function generateRandomString(length = 64) {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  // 使用数组拼接代替字符串拼接，性能提升显著
  const chars = new Array(length);
  for (let i = 0; i < length; i++) {
    chars[i] = charset.charAt(array[i] % charset.length);
  }
  return chars.join('');
}

/**
 * 生成真正的 Kyber-1024 密钥对
 * @returns {Promise<Object>} 密钥对 { publicKey, privateKey, algorithm }
 */
export async function generatePQCKeyPair() {
  console.log("🔐 开始生成真正的 Kyber-1024 密钥对...");
  
  try {
    // 使用 kyber-crystals 生成 Kyber-1024 密钥对
    const { publicKey, privateKey } = await kyber.keyPair();
    
    // 转换为 Base64
    const publicKeyBase64 = btoa(String.fromCharCode(...publicKey));
    const privateKeyBase64 = btoa(String.fromCharCode(...privateKey));
    
    console.log("✅ Kyber-1024 密钥对生成成功!");
    console.log("📊 公钥长度:", publicKey.length, "字节");
    console.log("📊 私钥长度:", privateKey.length, "字节");
    console.log("✅ 公钥和私钥完全独立!");
    
    return {
      publicKey: publicKeyBase64,
      privateKey: privateKeyBase64,
      algorithm: "Kyber-1024",
      generatedAt: new Date().toISOString(),
      keyId: generateRandomString(16),
    };
  } catch (error) {
    console.error("生成 Kyber-1024 密钥对失败:", error);
    throw error;
  }
}

/**
 * 高效地将 Uint8Array 转换为 Base64 字符串
 * 分批处理以避免调用栈溢出
 */
function uint8ArrayToBase64(bytes) {
  // 分批处理，避免展开操作符导致调用栈溢出
  const chunkSize = 8192; // 每次处理8KB
  let binaryString = '';
  
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    binaryString += String.fromCharCode.apply(null, chunk);
  }
  
  return btoa(binaryString);
}

/**
 * 生成 Dilithium 签名密钥对（用于数字签名）
 * Dilithium 是后量子密码学中的数字签名算法
 * @returns {Object} 密钥对 { publicKey, privateKey, algorithm }
 */
export function generateDilithiumKeyPair(extraEntropy = null) {
  // 模拟 Dilithium 密钥生成过程
  // Dilithium-3 公钥长度约1952字节，私钥长度约4000字节
  // 这里使用模拟数据，实际应使用真实的 Dilithium 算法库
  
  // 优化：直接生成随机字节数组，然后转换为Base64，避免中间的字符串转换
  // 这比先生成字符串再编码快得多（性能提升约10-50倍）
  const publicKeyBytes = new Uint8Array(1952); // Dilithium-3 公钥长度
  const privateKeyBytes = new Uint8Array(4000); // Dilithium-3 私钥长度
  
  crypto.getRandomValues(publicKeyBytes);
  crypto.getRandomValues(privateKeyBytes);

  // 如果传入了额外熵（Uint8Array），把它混合到随机字节中以增加熵来源
  if (extraEntropy && extraEntropy instanceof Uint8Array && extraEntropy.length > 0) {
    // 将 extraEntropy 循环 XOR 到公钥和私钥字节中
    for (let i = 0; i < publicKeyBytes.length; i++) {
      publicKeyBytes[i] = publicKeyBytes[i] ^ extraEntropy[i % extraEntropy.length];
    }
    for (let i = 0; i < privateKeyBytes.length; i++) {
      privateKeyBytes[i] = privateKeyBytes[i] ^ extraEntropy[i % extraEntropy.length];
    }
  }
  
  // 将字节数组转换为Base64字符串（使用分批处理避免栈溢出）
  const publicKey = uint8ArrayToBase64(publicKeyBytes);
  const privateKey = uint8ArrayToBase64(privateKeyBytes);
  
  return {
    publicKey: publicKey,
    privateKey: privateKey,
    algorithm: 'Dilithium-3',
    generatedAt: new Date().toISOString(),
    keyId: generateRandomString(16) // 密钥ID
  };
}

/**
 * 对摘要进行签名（模拟实现，使用 HMAC-SHA256 基于私钥字符串）
 * @param {string} privateKeyBase64 - 私钥的 Base64 字符串
 * @param {ArrayBuffer|Uint8Array} digest - 待签名的摘要（例如 SHA-256 的输出）
 * @returns {Promise<string>} Base64 编码的签名
 */
export async function signDigest(privateKeyBase64, digest) {
  try {
    // 将 privateKeyBase64 解码为 Uint8Array
    const keyBytes = Uint8Array.from(atob(privateKeyBase64), c => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const data = digest instanceof ArrayBuffer ? digest : (digest.buffer || new Uint8Array(digest).buffer);
    const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, data);
    const sigU8 = new Uint8Array(sigBuf);
    // 转为 base64
    let binary = '';
    for (let i = 0; i < sigU8.length; i++) binary += String.fromCharCode(sigU8[i]);
    return btoa(binary);
  } catch (err) {
    console.error('signDigest 失败', err);
    throw err;
  }
}

/**
 * 验证签名（本地模拟）：需要私钥才能验证（仅用于前端本地校验）
 * @param {string} privateKeyBase64 - 私钥 Base64，用于重新生成签名并比较
 * @param {ArrayBuffer|Uint8Array} digest
 * @param {string} signatureBase64
 * @returns {Promise<boolean>}
 */
export async function verifyDigestWithPrivateKey(privateKeyBase64, digest, signatureBase64) {
  try {
    const expected = await signDigest(privateKeyBase64, digest);
    return expected === signatureBase64;
  } catch (err) {
    return false;
  }
}

/**
 * 导出密钥（格式化显示）
 * @param {string} key 密钥
 * @param {string} type 'public' | 'private'
 * @returns {string} 格式化后的密钥
 */
export function formatKeyForDisplay(key, type = 'public') {
  if (!key) return '';
  // 每64个字符换行
  const chunks = [];
  for (let i = 0; i < key.length; i += 64) {
    chunks.push(key.substring(i, i + 64));
  }
  return chunks.join('\n');
}

/**
 * 导出密钥为文件
 * @param {string} key 密钥
 * @param {string} filename 文件名
 */
export function exportKeyToFile(key, filename) {
  const blob = new Blob([key], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * 生成 AES-256 会话密钥（32字节）
 * @returns {Uint8Array} AES-256 密钥（32字节）
 */
export function generateAES256SessionKey() {
  const key = new Uint8Array(32); // AES-256 需要 32 字节
  crypto.getRandomValues(key);
  return key;
}

/**
 * 生成随机 IV（初始化向量，12字节用于 AES-GCM）
 * @returns {Uint8Array} IV（12字节）
 */
export function generateIV() {
  const iv = new Uint8Array(12); // AES-GCM 使用 12 字节 IV
  crypto.getRandomValues(iv);
  return iv;
}

/**
 * 使用 AES-256-GCM 加密文件
 * @param {File|Blob|ArrayBuffer} file - 要加密的文件
 * @param {Uint8Array} sessionKey - AES-256 会话密钥
 * @param {Uint8Array} iv - 初始化向量
 * @returns {Promise<{encryptedData: Uint8Array, tag: Uint8Array}>} 加密后的数据和认证标签
 */
export async function encryptFileWithAES(file, sessionKey, iv) {
  try {
    // 将文件转换为 ArrayBuffer
    let fileData;
    if (file instanceof File || file instanceof Blob) {
      fileData = await file.arrayBuffer();
    } else if (file instanceof ArrayBuffer) {
      fileData = file;
    } else {
      throw new Error('不支持的文件类型');
    }

    // 导入密钥
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      sessionKey,
      { name: 'AES-GCM' },
      false,
      ['encrypt']
    );

    // 使用 AES-256-GCM 加密
    const encryptedData = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
        tagLength: 128, // GCM 认证标签长度 128 位
      },
      keyMaterial,
      fileData
    );

    // 提取认证标签（最后 16 字节）
    const encryptedArray = new Uint8Array(encryptedData);
    const tag = encryptedArray.slice(-16);
    const ciphertext = encryptedArray.slice(0, -16);

    return {
      encryptedData: ciphertext,
      tag: tag,
    };
  } catch (error) {
    console.error('文件加密失败:', error);
    throw error;
  }
}

/**
 * 使用真正的 Kyber-1024 加密会话密钥
 * @param {Uint8Array} sessionKey - AES 会话密钥
 * @param {string|Uint8Array} publicKey - Kyber公钥（Base64 字符串或 Uint8Array）
 * @returns {Promise<{encryptedKey: string, ciphertext: string}>} 加密后的会话密钥
 */
export async function encryptSessionKeyWithKyber(sessionKey, publicKey) {
  console.log("🔐 开始使用 Kyber-1024 加密会话密钥");
  
  try {
    // 解析公钥
    let publicKeyBytes;
    if (typeof publicKey === "string") {
      publicKeyBytes = Uint8Array.from(atob(publicKey), c => c.charCodeAt(0));
      console.log("📝 接收到 Base64 公钥,前50字符:", publicKey.substring(0, 50));
    } else {
      publicKeyBytes = publicKey;
      console.log("📝 接收到 Uint8Array 公钥");
    }
    
    console.log("📊 接收者公钥长度:", publicKeyBytes.length, "字节");
    console.log("📊 会话密钥长度:", sessionKey.length, "字节");
    
    // 🔑 使用 kyber-crystals 的 encrypt 方法生成密文和共享密钥
    const { cyphertext, secret } = await kyber.encrypt(publicKeyBytes);
    
    console.log("✅ Kyber 封装成功!");
    console.log("📊 Kyber 密文长度:", cyphertext.length, "字节");
    console.log("📊 共享密钥长度:", secret.length, "字节");
    console.log("🔑 Kyber共享密钥(前16字节):", btoa(String.fromCharCode(...secret.slice(0, 16))));
    console.log("🔑 Kyber共享密钥(完整32字节):", btoa(String.fromCharCode(...secret)));
    console.log("📦 Kyber密文(前32字节):", btoa(String.fromCharCode(...cyphertext.slice(0, 32))));
    
    // 使用共享密钥派生 AES 密钥
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      secret,
      { name: "HKDF" },
      false,
      ["deriveBits"]
    );
    
    const derivedKey = await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        salt: new TextEncoder().encode("Kyber1024-SessionKey"),
        info: new TextEncoder().encode("AES-Encryption"),
        hash: "SHA-256",
      },
      keyMaterial,
      256
    );
    
    const encryptionKey = await crypto.subtle.importKey(
      "raw",
      new Uint8Array(derivedKey),
      { name: "AES-GCM" },
      false,
      ["encrypt"]
    );
    
    // 使用派生密钥加密会话密钥
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv, tagLength: 128 },
      encryptionKey,
      sessionKey
    );
    
    const encryptedArray = new Uint8Array(encrypted);
    // ✅ AES-GCM 的输出已经包含 tag,不需要手动分离
    // 格式: 密文(32) + tag(16) = 48 字节
    
    // 组合: Kyber密文(1568) + IV(12) + AES-GCM输出(48) = 1628 字节
    const fullCiphertext = new Uint8Array(
      cyphertext.length + iv.length + encryptedArray.length
    );
    
    let offset = 0;
    fullCiphertext.set(cyphertext, offset);
    offset += cyphertext.length;
    fullCiphertext.set(iv, offset);
    offset += iv.length;
    fullCiphertext.set(encryptedArray, offset);
    
    console.log("✅ Kyber-1024 加密完成,总密文长度:", fullCiphertext.length, "字节");
    console.log("📊 Kyber密文:", cyphertext.length, "字节");
    
    return {
      encryptedKey: btoa(String.fromCharCode(...fullCiphertext)),
      ciphertext: btoa(String.fromCharCode(...fullCiphertext)),
    };
  } catch (error) {
    console.error("Kyber-1024 加密失败:", error);
    throw error;
  }
}

/**
 * 加密文件（完整流程：生成会话密钥 -> AES 加密文件 -> Kyber 加密会话密钥）
 * @param {File} file - 要加密的文件
 * @param {string} publicKey - 接收方的 Kyber 公钥（Base64 字符串）
 * @returns {Promise<{encryptedFile: Blob, encryptedSessionKey: string, iv: string, fileName: string, fileSize: number}>} 加密结果
 */
export async function encryptFile(file, publicKey) {
  try {
    // 1. 生成 AES-256 会话密钥
    const sessionKey = generateAES256SessionKey();

    // 2. 生成 IV
    const iv = generateIV();

    // 3. 使用 AES-256-GCM 加密文件
    const { encryptedData, tag } = await encryptFileWithAES(file, sessionKey, iv);

    // 4. 组合加密文件：加密数据 + 认证标签
    const encryptedFileArray = new Uint8Array(encryptedData.length + tag.length);
    encryptedFileArray.set(encryptedData, 0);
    encryptedFileArray.set(tag, encryptedData.length);

    // 5. 使用 Kyber 公钥加密会话密钥
    const { encryptedKey } = await encryptSessionKeyWithKyber(sessionKey, publicKey);

    // 6. 将 IV 编码为 Base64
    const ivBase64 = btoa(String.fromCharCode(...iv));

    return {
      encryptedFile: new Blob([encryptedFileArray], { type: 'application/octet-stream' }),
      encryptedSessionKey: encryptedKey,
      iv: ivBase64,
      fileName: file.name,
      fileSize: file.size,
      originalFileName: file.name,
    };
  } catch (error) {
    console.error('文件加密失败:', error);
    throw error;
  }
}

/**
 * 为多个好友加密文件（用于分享）
 * @param {File} file - 要加密的文件
 * @param {string} ownPublicKey - 用户自己的公钥（用来加密会话密钥，供自己解密）
 * @param {Array<{userId, publicKey}>} friendsPublicKeys - 好友的公钥列表
 * @returns {Promise<Object>} 加密数据，包含多份会话密钥
 */
export async function encryptFileForFriends(file, ownPublicKey, friendsPublicKeys = []) {
  try {
    // 1. 生成 AES-256 会话密钥（所有人共用同一个会话密钥加密文件）
    const sessionKey = generateAES256SessionKey();

    // 2. 生成 IV
    const iv = generateIV();

    // 3. 使用 AES-256-GCM 加密文件
    const { encryptedData, tag } = await encryptFileWithAES(file, sessionKey, iv);

    // 4. 组合加密文件：加密数据 + 认证标签
    const encryptedFileArray = new Uint8Array(encryptedData.length + tag.length);
    encryptedFileArray.set(encryptedData, 0);
    encryptedFileArray.set(tag, encryptedData.length);

    // 5. 用自己的公钥加密会话密钥
    const { encryptedKey: ownEncryptedKey } = await encryptSessionKeyWithKyber(sessionKey, ownPublicKey);

    // 6. 用每个好友的公钥加密会话密钥
    const sharedWith = [];
    for (const friend of friendsPublicKeys) {
      try {
        const { encryptedKey } = await encryptSessionKeyWithKyber(sessionKey, friend.publicKey);
        sharedWith.push({
          userId: friend.userId,
          encryptedSessionKey: encryptedKey,
        });
      } catch (err) {
        console.warn(`为好友 ${friend.userId} 加密失败:`, err);
        // 继续处理其他好友，不中断流程
      }
    }

    // 7. 将 IV 编码为 Base64
    const ivBase64 = btoa(String.fromCharCode(...iv));

    return {
      encryptedFile: new Blob([encryptedFileArray], { type: 'application/octet-stream' }),
      ownEncryptedSessionKey: ownEncryptedKey,
      sharedWith: sharedWith, // 分享给好友的加密会话密钥
      iv: ivBase64,
      fileName: file.name,
      fileSize: file.size,
      originalFileName: file.name,
    };
  } catch (error) {
    console.error('为好友加密文件失败:', error);
    throw error;
  }
}

/**
 * 使用真正的 Kyber-1024 解密会话密钥
 * @param {string} encryptedSessionKey - 加密的会话密钥（Base64 字符串）
 * @param {string} privateKey - Kyber私钥（Base64 字符串）
 * @returns {Promise<Uint8Array>} 解密后的会话密钥
 */
export async function decryptSessionKeyWithKyber(encryptedSessionKey, privateKey) {
  let fullCiphertext, privateKeyBytes, kyberCipherText, iv;
  
  try {
    console.log("🔓 开始使用 Kyber-1024 解密会话密钥");
    
    // 解码 Base64
    fullCiphertext = Uint8Array.from(atob(encryptedSessionKey), (c) => c.charCodeAt(0));
    privateKeyBytes = Uint8Array.from(atob(privateKey), (c) => c.charCodeAt(0));
    
    console.log("📊 总密文长度:", fullCiphertext.length, "字节");
    console.log("📊 私钥长度:", privateKeyBytes.length, "字节");
    console.log("📝 私钥(Base64前50字符):", privateKey.substring(0, 50));
    
    // 🔍 解析密文格式: Kyber密文(1568) + IV(12) + AES-GCM输出(48)
    // 总长度 = 1568 + 12 + 48 = 1628 字节
    // Kyber密文长度 = 总长度 - 12 - 48 = 总长度 - 60
    const KYBER_CIPHERTEXT_LENGTH = fullCiphertext.length - 60;
    
    console.log("📊 推断的 Kyber 密文长度:", KYBER_CIPHERTEXT_LENGTH, "字节");
    
    // 提取各部分: Kyber密文 + IV(12) + AES-GCM输出(密文32+tag16=48)
    kyberCipherText = fullCiphertext.slice(0, KYBER_CIPHERTEXT_LENGTH);
    iv = fullCiphertext.slice(KYBER_CIPHERTEXT_LENGTH, KYBER_CIPHERTEXT_LENGTH + 12);
    const aesGcmOutput = fullCiphertext.slice(KYBER_CIPHERTEXT_LENGTH + 12);
    
    console.log("📊 各部分长度:", {
      kyberCipherText: kyberCipherText.length,
      iv: iv.length,
      aesGcmOutput: aesGcmOutput.length,
    });
    
    // 🔑 使用 kyber-crystals 的 decrypt 方法恢复共享密钥
    console.log("🔑 使用 Kyber-1024 解密...");
    console.log("📦 传入 Kyber 密文(前32字节):", btoa(String.fromCharCode(...kyberCipherText.slice(0, 32))));
    const sharedSecret = await kyber.decrypt(kyberCipherText, privateKeyBytes);
    
    console.log("✅ Kyber 解密成功,共享密钥长度:", sharedSecret.length, "字节");
    console.log("🔑 恢复的Kyber共享密钥(前16字节):", btoa(String.fromCharCode(...sharedSecret.slice(0, 16))));
    console.log("🔑 恢复的Kyber共享密钥(完整32字节):", btoa(String.fromCharCode(...sharedSecret)));
    
    // 使用共享密钥派生 AES 密钥 (与加密时相同)
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      sharedSecret,
      { name: "HKDF" },
      false,
      ["deriveBits"]
    );
    
    const derivedKey = await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        salt: new TextEncoder().encode("Kyber1024-SessionKey"),
        info: new TextEncoder().encode("AES-Encryption"),
        hash: "SHA-256",
      },
      keyMaterial,
      256
    );
    
    const decryptionKey = await crypto.subtle.importKey(
      "raw",
      new Uint8Array(derivedKey),
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );
    
    // ✅ AES-GCM 输出已经包含 tag,直接使用
    console.log("🔓 解密会话密钥...");
    console.log("📊 AES-GCM 输入长度:", aesGcmOutput.length, "字节 (应为 48 = 32密文 + 16tag)");
    
    const decrypted = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv,
        tagLength: 128,
      },
      decryptionKey,
      aesGcmOutput
    );
    
    console.log("✅ Kyber-1024 解密成功,会话密钥长度:", decrypted.byteLength, "字节");
    console.log("🔓 恢复的AES会话密钥(前16字节):", btoa(String.fromCharCode(...new Uint8Array(decrypted).slice(0, 16))));
    console.log("🔓 恢复的AES会话密钥(完整32字节):", btoa(String.fromCharCode(...new Uint8Array(decrypted))));
    return new Uint8Array(decrypted);
  } catch (error) {
    console.error("🚨 Kyber-1024 解密失败:", error);
    console.error("🔍 错误详情:", {
      总密文长度: fullCiphertext?.length || 0,
      私钥Base64长度: privateKey?.length || 0,
      私钥字节长度: privateKeyBytes?.length || 0,
      Kyber密文长度: kyberCipherText?.length || 0,
      IV长度: iv?.length || 0,
    });
    throw new Error(
      "Kyber-1024 解密失败，可能是密钥不匹配或数据已损坏: " + error.message
    );
  }
}

/**
 * 使用 AES-256-GCM 解密文件
 * @param {File|Blob|ArrayBuffer|Uint8Array} encryptedFile - 加密的文件（包含加密数据和认证标签）
 * @param {Uint8Array} sessionKey - AES-256 会话密钥
 * @param {Uint8Array} iv - 初始化向量
 * @returns {Promise<Uint8Array>} 解密后的文件数据
 */
export async function decryptFileWithAES(encryptedFile, sessionKey, iv) {
  try {
    // 将文件转换为 ArrayBuffer
    let encryptedData;
    if (encryptedFile instanceof File || encryptedFile instanceof Blob) {
      encryptedData = await encryptedFile.arrayBuffer();
    } else if (encryptedFile instanceof ArrayBuffer) {
      encryptedData = encryptedFile;
    } else if (encryptedFile instanceof Uint8Array) {
      encryptedData = encryptedFile.buffer;
    } else {
      throw new Error('不支持的文件类型');
    }

    // 提取认证标签（最后 16 字节）
    const encryptedArray = new Uint8Array(encryptedData);
    const tag = encryptedArray.slice(-16);
    const ciphertext = encryptedArray.slice(0, -16);

    // 导入密钥
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      sessionKey,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    // 组合密文：ciphertext + tag（Web Crypto API 需要）
    const ciphertextWithTag = new Uint8Array(ciphertext.length + tag.length);
    ciphertextWithTag.set(ciphertext, 0);
    ciphertextWithTag.set(tag, ciphertext.length);

    // 使用 AES-256-GCM 解密
    const decryptedData = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
        tagLength: 128, // GCM 认证标签长度 128 位
      },
      keyMaterial,
      ciphertextWithTag
    );

    return new Uint8Array(decryptedData);
  } catch (error) {
    console.error('文件解密失败:', error);
    throw new Error('文件解密失败，可能是密钥不匹配或文件已损坏');
  }
}

/**
 * 解密文件（完整流程：Kyber 解密会话密钥 -> AES 解密文件）
 * @param {Blob|ArrayBuffer|Uint8Array} encryptedFile - 加密的文件（包含加密数据和认证标签）
 * @param {string} encryptedSessionKey - 加密的会话密钥（Base64 字符串）
 * @param {string} ivBase64 - 初始化向量（Base64 字符串）
 * @param {string} privateKey - Kyber 私钥（Base64 字符串）
 * @param {string} fileName - 原始文件名（可选）
 * @returns {Promise<{decryptedFile: Blob, fileName: string}>} 解密结果
 */
export async function decryptFile(encryptedFile, encryptedSessionKey, ivBase64, privateKey, fileName = null) {
  try {
    // 1. 解码 IV
    const iv = Uint8Array.from(atob(ivBase64), c => c.charCodeAt(0));

    // 2. 使用 Kyber 私钥解密会话密钥
    const sessionKey = await decryptSessionKeyWithKyber(encryptedSessionKey, privateKey);

    // 3. 使用 AES-256-GCM 解密文件
    const decryptedData = await decryptFileWithAES(encryptedFile, sessionKey, iv);

    // 4. 创建解密后的文件 Blob
    const decryptedBlob = new Blob([decryptedData], { type: 'application/octet-stream' });

    return {
      decryptedFile: decryptedBlob,
      fileName: fileName || 'decrypted_file',
    };
  } catch (error) {
    console.error('文件解密失败:', error);
    throw error;
  }
}

/**
 * 计算文件哈希（SHA-256）
 * @param {File|Blob|ArrayBuffer|Uint8Array} file - 要计算哈希的文件
 * @returns {Promise<string>} 文件哈希值（十六进制字符串）
 */
export async function calculateFileHash(file) {
  try {
    // 将文件转换为 ArrayBuffer
    let fileData;
    if (file instanceof File || file instanceof Blob) {
      fileData = await file.arrayBuffer();
    } else if (file instanceof ArrayBuffer) {
      fileData = file;
    } else if (file instanceof Uint8Array) {
      fileData = file.buffer;
    } else {
      throw new Error('不支持的文件类型');
    }

    // 计算 SHA-256 哈希
    const hashBuffer = await crypto.subtle.digest('SHA-256', fileData);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    return hashHex;
  } catch (error) {
    console.error('计算文件哈希失败:', error);
    throw error;
  }
}

/**
 * 验证文件哈希
 * @param {File|Blob|ArrayBuffer|Uint8Array} file - 要验证的文件
 * @param {string} expectedHash - 期望的哈希值（十六进制字符串）
 * @returns {Promise<boolean>} 哈希是否匹配
 */
export async function verifyFileHash(file, expectedHash) {
  try {
    const actualHash = await calculateFileHash(file);
    return actualHash.toLowerCase() === expectedHash.toLowerCase();
  } catch (error) {
    console.error('验证文件哈希失败:', error);
    return false;
  }
}

/**
 * 使用Dilithium-3私钥对消息签名
 * @param {Uint8Array} message - 要签名的消息
 * @param {string} privateKey - Dilithium-3私钥（Base64编码）
 * @returns {Promise<Uint8Array>} 签名结果
 */
export async function signWithDilithium(message, privateKey) {
  try {
    // 这里应该使用真实的Dilithium-3签名算法
    // 目前使用HMAC-SHA256作为模拟
    const encoder = new TextEncoder();
    const keyData = encoder.encode(privateKey);
    
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    
    const signature = await crypto.subtle.sign('HMAC', cryptoKey, message);
    return new Uint8Array(signature);
  } catch (error) {
    console.error('Dilithium签名失败:', error);
    throw error;
  }
}

/**
 * 使用Dilithium-3公钥验证签名
 * @param {Uint8Array} message - 原始消息
 * @param {Uint8Array} signature - 签名
 * @param {string} publicKey - Dilithium-3公钥（Base64编码）
 * @returns {Promise<boolean>} 签名是否有效
 */
export async function verifyWithDilithium(message, signature, publicKey) {
  try {
    // 这里应该使用真实的Dilithium-3验证算法
    // 目前使用HMAC-SHA256作为模拟
    const encoder = new TextEncoder();
    const keyData = encoder.encode(publicKey);
    
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    
    const isValid = await crypto.subtle.verify('HMAC', cryptoKey, signature, message);
    return isValid;
  } catch (error) {
    console.error('Dilithium验证失败:', error);
    return false;
  }
}

window._signDigest = signDigest;

