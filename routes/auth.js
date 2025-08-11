const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { User, Profile, Plan } = require('../models');
const { auth, validation, errors, rateLimit } = require('../middleware');
const { asyncHandler } = errors;
const router = express.Router();

// Register new user
router.post('/register',
  rateLimit.auth,
  validation.validateBody('userRegistration'),
  asyncHandler(async (req, res) => {
    const { email, name, password, terms_accepted, marketing_consent } = req.body;
    
    // Check if user already exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      throw new errors.ConflictError('User with this email already exists');
    }
    
    // Create user
    const user = await User.create({
      email,
      name,
      password,
      role: 'guest',
      terms_accepted,
      marketing_consent,
      email_verification_token: crypto.randomBytes(32).toString('hex')
    });
    
    // Create profile
    await Profile.create({
      user_id: user.id,
      handle: `user${user.id.slice(0, 8)}`, // Default handle (shortened)
      notification_preferences: {
        email_notifications: true,
        push_notifications: false,
        marketing_emails: marketing_consent,
        weekly_digest: true,
        comment_replies: true,
        new_content: false
      },
      privacy_settings: {
        profile_visibility: 'public',
        show_email: false,
        show_activity: true
      }
    });
    
    // Generate tokens
    const token = auth.generateToken(user);
    const refreshToken = auth.generateRefreshToken(user);
    
    // Update user with refresh token
    await user.update({ refresh_token: refreshToken });
    
    // Log registration
    req.app.locals.businessLogger?.logUserRegistration(user);
    
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: user.toJSON(),
        token,
        refresh_token: refreshToken,
        expires_in: process.env.JWT_EXPIRES_IN || '7d'
      }
    });
  })
);

// Login user
router.post('/login',
  rateLimit.auth,
  validation.validateBody('userLogin'),
  asyncHandler(async (req, res) => {
    const { email, password, remember_me } = req.body;
    
    // Find user with profile
    const user = await User.findOne({
      where: { email },
      include: [{
        model: Profile,
        as: 'Profile'
      }]
    });
    
    if (!user) {
      req.app.locals.securityLogger?.logFailedAuth(req, 'User not found', email);
      throw new errors.AuthenticationError('Invalid email or password');
    }
    
    // Check if account is active
    if (!user.is_active) {
      req.app.locals.securityLogger?.logFailedAuth(req, 'Account deactivated', email);
      throw new errors.AuthenticationError('Account is deactivated');
    }
    
    // Verify password
    const isValidPassword = await user.comparePassword(password);
    if (!isValidPassword) {
      req.app.locals.securityLogger?.logFailedAuth(req, 'Invalid password', email);
      throw new errors.AuthenticationError('Invalid email or password');
    }
    
    // Generate tokens
    const tokenExpiry = remember_me ? '30d' : (process.env.JWT_EXPIRES_IN || '7d');
    const token = auth.generateToken(user);
    const refreshToken = auth.generateRefreshToken(user);
    
    // Update user login info
    await user.update({
      last_login: new Date(),
      refresh_token: refreshToken
    });
    
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: user.toJSON(),
        profile: user.Profile,
        token,
        refresh_token: refreshToken,
        expires_in: tokenExpiry
      }
    });
  })
);

// Refresh token
router.post('/refresh',
  rateLimit.auth,
  asyncHandler(async (req, res) => {
    const { refresh_token } = req.body;
    
    if (!refresh_token) {
      throw new errors.AuthenticationError('Refresh token required');
    }
    
    try {
      // Verify refresh token
      const decoded = auth.verifyRefreshToken(refresh_token);
      
      // Find user
      const user = await User.findByPk(decoded.userId, {
        include: [{
          model: Profile,
          as: 'Profile'
        }]
      });
      
      if (!user || user.refresh_token !== refresh_token) {
        throw new errors.AuthenticationError('Invalid refresh token');
      }
      
      if (!user.is_active) {
        throw new errors.AuthenticationError('Account is deactivated');
      }
      
      // Generate new tokens
      const newToken = auth.generateToken(user);
      const newRefreshToken = auth.generateRefreshToken(user);
      
      // Update refresh token
      await user.update({ refresh_token: newRefreshToken });
      
      res.json({
        success: true,
        message: 'Token refreshed successfully',
        data: {
          token: newToken,
          refresh_token: newRefreshToken,
          expires_in: process.env.JWT_EXPIRES_IN || '7d'
        }
      });
    } catch (error) {
      throw new errors.AuthenticationError('Invalid or expired refresh token');
    }
  })
);

// Logout user
router.post('/logout',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    // Clear refresh token
    await req.user.update({ refresh_token: null });
    
    res.json({
      success: true,
      message: 'Logout successful'
    });
  })
);

// Logout from all devices
router.post('/logout-all',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    // Clear refresh token and increment token version to invalidate all tokens
    await req.user.update({
      refresh_token: null,
      token_version: (req.user.token_version || 0) + 1
    });
    
    res.json({
      success: true,
      message: 'Logged out from all devices'
    });
  })
);

// Request password reset
router.post('/forgot-password',
  rateLimit.passwordReset,
  validation.validateBody('passwordReset'),
  asyncHandler(async (req, res) => {
    const { email } = req.body;
    
    const user = await User.findOne({ where: { email } });
    
    // Always return success to prevent email enumeration
    if (!user) {
      return res.json({
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent'
      });
    }
    
    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    
    await user.update({
      password_reset_token: resetToken,
      password_reset_expires: resetTokenExpiry
    });
    
    // TODO: Send password reset email
    // await emailService.sendPasswordReset(user.email, resetToken);
    
    res.json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent'
    });
  })
);

// Reset password
router.post('/reset-password',
  rateLimit.passwordReset,
  validation.validateBody('passwordResetConfirm'),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body;
    
    const user = await User.findOne({
      where: {
        password_reset_token: token,
        password_reset_expires: {
          [require('sequelize').Op.gt]: new Date()
        }
      }
    });
    
    if (!user) {
      throw new errors.AuthenticationError('Invalid or expired reset token');
    }
    
    // Update password and clear reset token
    await user.update({
      password,
      password_reset_token: null,
      password_reset_expires: null,
      token_version: (user.token_version || 0) + 1 // Invalidate all existing tokens
    });
    
    res.json({
      success: true,
      message: 'Password reset successful'
    });
  })
);

// Change password
router.post('/change-password',
  auth.authenticateToken,
  validation.validateBody('passwordChange'),
  asyncHandler(async (req, res) => {
    const { current_password, new_password } = req.body;
    
    // Verify current password
    const isValidPassword = await req.user.comparePassword(current_password);
    if (!isValidPassword) {
      throw new errors.AuthenticationError('Current password is incorrect');
    }
    
    // Update password
    await req.user.update({
      password: new_password,
      token_version: (req.user.token_version || 0) + 1 // Invalidate all existing tokens
    });
    
    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  })
);

// Verify email
router.post('/verify-email',
  asyncHandler(async (req, res) => {
    const { token } = req.body;
    
    if (!token) {
      throw new errors.ValidationError('Verification token required');
    }
    
    const user = await User.findOne({
      where: { email_verification_token: token }
    });
    
    if (!user) {
      throw new errors.AuthenticationError('Invalid verification token');
    }
    
    await user.update({
      email_verified: true,
      email_verification_token: null,
      email_verified_at: new Date()
    });
    
    res.json({
      success: true,
      message: 'Email verified successfully'
    });
  })
);

// Resend email verification
router.post('/resend-verification',
  rateLimit.email,
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    if (req.user.email_verified) {
      throw new errors.ValidationError('Email is already verified');
    }
    
    const verificationToken = crypto.randomBytes(32).toString('hex');
    
    await req.user.update({
      email_verification_token: verificationToken
    });
    
    // TODO: Send verification email
    // await emailService.sendEmailVerification(req.user.email, verificationToken);
    
    res.json({
      success: true,
      message: 'Verification email sent'
    });
  })
);

// Get current user
router.get('/me',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const user = await User.findByPk(req.user.id, {
      include: [{
        model: Profile,
        as: 'Profile'
      }],
      attributes: { exclude: ['password', 'refresh_token', 'password_reset_token'] }
    });
    
    res.json({
      success: true,
      data: {
        user: user.toJSON(),
        profile: user.Profile
      }
    });
  })
);

// Update current user
router.patch('/me',
  auth.authenticateToken,
  validation.validateBody('userUpdate'),
  asyncHandler(async (req, res) => {
    const allowedFields = ['name', 'avatar_url', 'notification_preferences', 'privacy_settings'];
    const updateData = {};
    
    // Only include allowed fields
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });
    
    await req.user.update(updateData);
    
    // Reload user with profile
    const updatedUser = await User.findByPk(req.user.id, {
      include: [{
        model: Profile,
        as: 'Profile'
      }],
      attributes: { exclude: ['password', 'refresh_token', 'password_reset_token'] }
    });
    
    res.json({
      success: true,
      message: 'User updated successfully',
      data: {
        user: updatedUser.toJSON(),
        profile: updatedUser.Profile
      }
    });
  })
);

// Delete account
router.delete('/me',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const { password } = req.body;
    
    if (!password) {
      throw new errors.ValidationError('Password confirmation required');
    }
    
    // Verify password
    const isValidPassword = await req.user.comparePassword(password);
    if (!isValidPassword) {
      throw new errors.AuthenticationError('Password is incorrect');
    }
    
    // Soft delete user (deactivate)
    await req.user.update({
      is_active: false,
      deleted_at: new Date(),
      email: `deleted_${Date.now()}_${req.user.email}` // Prevent email conflicts
    });
    
    res.json({
      success: true,
      message: 'Account deleted successfully'
    });
  })
);

// Check Skool membership
router.post('/check-skool',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    // TODO: Implement Skool membership check via API or webhook
    // This would typically check against a Skool member list
    
    const isSkoolMember = false; // Placeholder
    
    if (isSkoolMember) {
      await req.user.update({
        role: 'skool_member',
        skool_member: true
      });
    }
    
    res.json({
      success: true,
      data: {
        is_skool_member: isSkoolMember,
        role: req.user.role
      }
    });
  })
);

// Generate API key
router.post('/api-key',
  auth.authenticateToken,
  auth.requirePaidAccess,
  asyncHandler(async (req, res) => {
    const apiKey = crypto.randomBytes(32).toString('hex');
    
    await req.user.update({ api_key: apiKey });
    
    res.json({
      success: true,
      message: 'API key generated successfully',
      data: {
        api_key: apiKey
      }
    });
  })
);

// Revoke API key
router.delete('/api-key',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    await req.user.update({ api_key: null });
    
    res.json({
      success: true,
      message: 'API key revoked successfully'
    });
  })
);

module.exports = router;