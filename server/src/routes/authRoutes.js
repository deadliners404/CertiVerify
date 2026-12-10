import express from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadPhoto, withUpload } from '../middleware/upload.js';
import {
  register,
  verifyOtpSchema,
  verifyRegistrationOtp,
  resendOtpSchema,
  resendRegistrationOtp,
  getRegistrationStatus,
  getDepartments,
  loginSchema,
  login,
  logout,
  me,
  editProfileSchema,
  updateProfile,
  getProfilePhoto,
  uploadProfilePhoto,
  deleteProfilePhoto,
  forgotSchema,
  forgotPassword,
  resetSchema,
  resetPassword
} from '../controllers/authController.js';

const router = express.Router();

router.post('/register', withUpload(uploadPhoto, 2), register);
router.post('/register/verify-otp', validate(verifyOtpSchema), verifyRegistrationOtp);
router.post('/register/resend-otp', validate(resendOtpSchema), resendRegistrationOtp);
router.get('/register/status/:token', getRegistrationStatus);
router.get('/departments', getDepartments);

router.post('/login', validate(loginSchema), login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.put('/profile', requireAuth, validate(editProfileSchema), updateProfile);
router.get('/profile/photo', requireAuth, getProfilePhoto);
router.post('/profile/photo', requireAuth, withUpload(uploadPhoto, 2), uploadProfilePhoto);
router.delete('/profile/photo', requireAuth, deleteProfilePhoto);

router.post('/forgot', validate(forgotSchema), forgotPassword);
router.post('/reset', validate(resetSchema), resetPassword);

export default router;
