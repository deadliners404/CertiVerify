import multer from 'multer';

export const MAX_BYTES = 4 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export const uploadSingle = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 }
}).single('file');

// Never trust the client's extension or Content-Type: check the magic bytes.
export const sniffFileType = (buffer) => {
  if (!buffer || buffer.length < 4) return null;

  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return { extension: 'pdf', contentType: 'application/pdf' };
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { extension: 'png', contentType: 'image/png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: 'jpg', contentType: 'image/jpeg' };
  }
  return null;
};

// Passport-style photo for registration. Kept small: it ends up in the profile.
export const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 }
}).single('photo');

export const sniffImageType = (buffer) => {
  if (!buffer || buffer.length < 4) return null;
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { extension: 'png', contentType: 'image/png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: 'jpg', contentType: 'image/jpeg' };
  }
  return null;
};

// Wraps multer middleware so routes don't repeat LIMIT_FILE_SIZE error handling.
export const withUpload = (middleware, maxMb = 4) => (req, res, next) =>
  middleware(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? `File must be smaller than ${maxMb} MB.`
      : err.message;
    return res.status(400).json({ message });
  });

export const sendFile = (res, { contentType, filename, data }) => {
  const safeName = String(filename || 'document').replace(/[\r\n"]/g, '_');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  return res.send(data);
};
