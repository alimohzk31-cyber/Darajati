// Some managed Windows environments fail Node's native GetUserNameEx lookup.
// tsx calls os.userInfo() before starting the app; use the standard Windows
// account environment variables only when that native lookup fails.
const os = require('node:os');
const originalUserInfo = os.userInfo.bind(os);

os.userInfo = function userInfo(options) {
  try {
    return originalUserInfo(options);
  } catch (error) {
    if (process.platform !== 'win32' || error?.code !== 'ERR_SYSTEM_ERROR') {
      throw error;
    }
    const username = process.env.USERNAME || 'darajati';
    if (options?.encoding === 'buffer') {
      const encode = (value) => Buffer.from(value, 'utf8');
      return {
        username: encode(username),
        uid: -1,
        gid: -1,
        shell: encode(process.env.COMSPEC || ''),
        homedir: encode(process.env.USERPROFILE || os.tmpdir()),
      };
    }
    return {
      username,
      uid: -1,
      gid: -1,
      shell: process.env.COMSPEC || '',
      homedir: process.env.USERPROFILE || os.tmpdir(),
    };
  }
};

// tsx bundles ESM imports separately from CommonJS requires. Intercept both
// resolution spellings before its CLI is loaded so its internal `os` import
// receives the same safe fallback on this Windows host.
const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function loadWithOsFallback(request, parent, isMain) {
  if (request === 'os' || request === 'node:os') {
    const osModule = originalLoad.call(this, request, parent, isMain);
    if (!osModule.__darajatiUserInfoFallback) {
      const userInfo = osModule.userInfo.bind(osModule);
      osModule.userInfo = (options) => {
        try {
          return userInfo(options);
        } catch (error) {
          if (process.platform !== 'win32' || error?.code !== 'ERR_SYSTEM_ERROR') throw error;
          const username = process.env.USERNAME || 'darajati';
          const encode = (value) => options?.encoding === 'buffer' ? Buffer.from(value, 'utf8') : value;
          return {
            username: encode(username), uid: -1, gid: -1,
            shell: encode(process.env.COMSPEC || ''),
            homedir: encode(process.env.USERPROFILE || osModule.tmpdir()),
          };
        }
      };
      Object.defineProperty(osModule, '__darajatiUserInfoFallback', { value: true });
    }
    return osModule;
  }
  return originalLoad.call(this, request, parent, isMain);
};
