/**
 * 后量子密码学密钥生成工具
 * 当前版本使用模拟算法，后续可接入真实的PQC算法（如Kyber、Dilithium）
 */

/**
 * 生成随机字符串（模拟密钥生成）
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
 * 模拟生成后量子密钥对（Kyber-768风格）
 * @returns {Object} 密钥对 { publicKey, privateKey, algorithm }
 */
export function generatePQCKeyPair() {
  // 模拟密钥生成过程（实际应使用liboqs或类似库）
  const publicKey = generateRandomString(1568); // Kyber-768公钥长度约1568字节（Base64编码后）
  const privateKey = generateRandomString(2400); // Kyber-768私钥长度约2400字节
  
  return {
    publicKey: btoa(publicKey).substring(0, 200), // Base64编码并截取
    privateKey: btoa(privateKey).substring(0, 300), // Base64编码并截取
    algorithm: 'Kyber-768',
    generatedAt: new Date().toISOString(),
    keyId: generateRandomString(16) // 密钥ID
  };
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
 * 使用 Kyber 公钥加密会话密钥（模拟）
 * 实际应用应使用真实的 Kyber 算法
 * @param {Uint8Array} sessionKey - AES 会话密钥
 * @param {string} publicKey - Kyber 公钥（Base64 字符串）
 * @returns {Promise<{encryptedKey: string, ciphertext: string}>} 加密后的会话密钥
 */
export async function encryptSessionKeyWithKyber(sessionKey, publicKey) {
  // 模拟 Kyber 密钥封装
  // 实际应用中应使用真实的 Kyber KEM（密钥封装机制）
  
  // 生成随机共享秘密（模拟 Kyber 的共享秘密）
  const sharedSecret = new Uint8Array(32);
  crypto.getRandomValues(sharedSecret);

  // 使用 HKDF 从共享秘密派生加密密钥（模拟）
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    sharedSecret,
    { name: 'HKDF' },
    false,
    ['deriveBits']
  );

  const derivedKey = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      salt: new TextEncoder().encode('Kyber-Simulation'),
      info: new TextEncoder().encode('SessionKey-Encryption'),
      hash: 'SHA-256',
    },
    keyMaterial,
    256 // 256 位
  );

  // 使用派生密钥加密会话密钥（模拟 Kyber 密文）
  const encryptionKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(derivedKey),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv,
      tagLength: 128,
    },
    encryptionKey,
    sessionKey
  );

  const encryptedArray = new Uint8Array(encrypted);
  const ciphertext = encryptedArray.slice(0, -16);
  const tag = encryptedArray.slice(-16);

  // 组合密文：IV + ciphertext + tag + 共享秘密（模拟 Kyber 密文）
  // 实际 Kyber 密文结构不同，这里仅作模拟
  const fullCiphertext = new Uint8Array(iv.length + ciphertext.length + tag.length + sharedSecret.length);
  fullCiphertext.set(iv, 0);
  fullCiphertext.set(ciphertext, iv.length);
  fullCiphertext.set(tag, iv.length + ciphertext.length);
  fullCiphertext.set(sharedSecret, iv.length + ciphertext.length + tag.length);

  return {
    encryptedKey: btoa(String.fromCharCode(...fullCiphertext)),
    ciphertext: btoa(String.fromCharCode(...fullCiphertext)),
  };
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
 * 使用 Kyber 私钥解密会话密钥（模拟）
 * 实际应用应使用真实的 Kyber 算法
 * @param {string} encryptedSessionKey - 加密的会话密钥（Base64 字符串）
 * @param {string} privateKey - Kyber 私钥（Base64 字符串）
 * @returns {Promise<Uint8Array>} 解密后的会话密钥
 */
export async function decryptSessionKeyWithKyber(encryptedSessionKey, privateKey) {
  try {
    // 解码 Base64 密文
    const fullCiphertext = Uint8Array.from(atob(encryptedSessionKey), c => c.charCodeAt(0));
    
    // 提取各部分：IV (12) + ciphertext + tag (16) + sharedSecret (32)
    const iv = fullCiphertext.slice(0, 12);
    const tag = fullCiphertext.slice(-48, -32);
    const ciphertext = fullCiphertext.slice(12, -48);
    const sharedSecret = fullCiphertext.slice(-32);

    // 使用 HKDF 从共享秘密派生解密密钥（模拟）
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      sharedSecret,
      { name: 'HKDF' },
      false,
      ['deriveBits']
    );

    const derivedKey = await crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        salt: new TextEncoder().encode('Kyber-Simulation'),
        info: new TextEncoder().encode('SessionKey-Encryption'),
        hash: 'SHA-256',
      },
      keyMaterial,
      256 // 256 位
    );

    // 使用派生密钥解密会话密钥
    const decryptionKey = await crypto.subtle.importKey(
      'raw',
      new Uint8Array(derivedKey),
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    // 组合密文：IV + ciphertext + tag
    const encryptedData = new Uint8Array(iv.length + ciphertext.length + tag.length);
    encryptedData.set(iv, 0);
    encryptedData.set(ciphertext, iv.length);
    encryptedData.set(tag, iv.length + ciphertext.length);

    const decrypted = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
        tagLength: 128,
      },
      decryptionKey,
      encryptedData
    );

    return new Uint8Array(decrypted);
  } catch (error) {
    console.error('解密会话密钥失败:', error);
    throw new Error('解密会话密钥失败，可能是密钥不匹配或数据已损坏');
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
window._signDigest = signDigest;

