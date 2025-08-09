const { body, param, query, validationResult } = require('express-validator');
const logger = require('../utils/logger');

// 验证结果处理中间件
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logger.warn('Validation errors:', {
      errors: errors.array(),
      url: req.url,
      method: req.method,
      userId: req.user ? req.user.id : 'anonymous'
    });
    
    return res.status(400).json({
      success: false,
      message: '输入数据验证失败',
      errors: errors.array()
    });
  }
  next();
};

// 用户注册验证
const validateUserRegistration = [
  body('username')
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage('用户名长度必须在3-30个字符之间')
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage('用户名只能包含字母、数字、下划线和连字符'),
  
  body('email')
    .trim()
    .isEmail()
    .withMessage('请输入有效的邮箱地址')
    .normalizeEmail(),
  
  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('密码长度必须在8-128个字符之间')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('密码必须包含至少一个大写字母、一个小写字母、一个数字和一个特殊字符'),
  
  handleValidationErrors
];

// 用户登录验证
const validateUserLogin = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('请输入有效的邮箱地址')
    .normalizeEmail(),
  
  body('password')
    .notEmpty()
    .withMessage('密码不能为空'),
  
  handleValidationErrors
];

// 用户信息更新验证
const validateUserUpdate = [
  body('username')
    .optional()
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage('用户名长度必须在3-30个字符之间')
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage('用户名只能包含字母、数字、下划线和连字符'),
  
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('请输入有效的邮箱地址')
    .normalizeEmail(),
  
  handleValidationErrors
];

// 密码修改验证
const validatePasswordChange = [
  body('currentPassword')
    .notEmpty()
    .withMessage('当前密码不能为空'),
  
  body('newPassword')
    .isLength({ min: 8, max: 128 })
    .withMessage('新密码长度必须在8-128个字符之间')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('新密码必须包含至少一个大写字母、一个小写字母、一个数字和一个特殊字符'),
  
  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('确认密码与新密码不匹配');
      }
      return true;
    }),
  
  handleValidationErrors
];

// 项目创建验证
const validateProjectCreation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('项目名称长度必须在1-100个字符之间')
    .matches(/^[\u4e00-\u9fa5a-zA-Z0-9_\-\s]+$/)
    .withMessage('项目名称只能包含中文、英文、数字、下划线、连字符和空格'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('项目描述不能超过500个字符'),
  
  body('language')
    .optional()
    .isIn(['verilog', 'vhdl', 'systemverilog'])
    .withMessage('不支持的硬件描述语言'),
  
  body('is_public')
    .optional()
    .isBoolean()
    .withMessage('is_public必须是布尔值'),
  
  handleValidationErrors
];

// 项目更新验证
const validateProjectUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('项目名称长度必须在1-100个字符之间')
    .matches(/^[\u4e00-\u9fa5a-zA-Z0-9_\-\s]+$/)
    .withMessage('项目名称只能包含中文、英文、数字、下划线、连字符和空格'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('项目描述不能超过500个字符'),
  
  body('language')
    .optional()
    .isIn(['verilog', 'vhdl', 'systemverilog'])
    .withMessage('不支持的硬件描述语言'),
  
  body('is_public')
    .optional()
    .isBoolean()
    .withMessage('is_public必须是布尔值'),
  
  handleValidationErrors
];

// 文件创建验证
const validateFileCreation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('文件名长度必须在1-100个字符之间')
    .matches(/^[a-zA-Z0-9_\-\.]+$/)
    .withMessage('文件名只能包含字母、数字、下划线、连字符和点'),
  
  body('folder')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('文件夹路径不能超过200个字符')
    .matches(/^[a-zA-Z0-9_\-\/]*$/)
    .withMessage('文件夹路径只能包含字母、数字、下划线、连字符和斜杠'),
  
  body('content')
    .optional()
    .isLength({ max: 1000000 })
    .withMessage('文件内容不能超过1MB'),
  
  body('file_type')
    .optional()
    .isIn(['source', 'testbench', 'constraint', 'include'])
    .withMessage('不支持的文件类型'),
  
  handleValidationErrors
];

// 文件更新验证
const validateFileUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('文件名长度必须在1-100个字符之间')
    .matches(/^[a-zA-Z0-9_\-\.]+$/)
    .withMessage('文件名只能包含字母、数字、下划线、连字符和点'),
  
  body('folder')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('文件夹路径不能超过200个字符')
    .matches(/^[a-zA-Z0-9_\-\/]*$/)
    .withMessage('文件夹路径只能包含字母、数字、下划线、连字符和斜杠'),
  
  body('content')
    .optional()
    .isLength({ max: 1000000 })
    .withMessage('文件内容不能超过1MB'),
  
  handleValidationErrors
];

// 编译验证
const validateCompile = [
  body('top_module')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('顶层模块名长度必须在1-100个字符之间')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('顶层模块名必须以字母或下划线开头，只能包含字母、数字和下划线'),
  
  body('compile_options')
    .optional()
    .isObject()
    .withMessage('编译选项必须是对象'),
  
  handleValidationErrors
];

// 仿真验证
const validateSimulation = [
  body('testbench_file')
    .notEmpty()
    .withMessage('测试文件ID不能为空')
    .isUUID()
    .withMessage('测试文件ID格式无效'),
  
  body('simulation_time')
    .optional()
    .matches(/^\d+[munpf]?s$/)
    .withMessage('仿真时间格式无效，例如：1000ns, 1us, 1ms'),
  
  body('simulation_options')
    .optional()
    .isObject()
    .withMessage('仿真选项必须是对象'),
  
  handleValidationErrors
];

// AI聊天验证
const validateAIChat = [
  body('message')
    .trim()
    .isLength({ min: 1, max: 4000 })
    .withMessage('消息长度必须在1-4000个字符之间'),
  
  body('context')
    .optional()
    .isObject()
    .withMessage('上下文必须是对象'),
  
  body('project_id')
    .optional()
    .isUUID()
    .withMessage('项目ID格式无效'),
  
  handleValidationErrors
];

// 代码转换验证
const validateCodeConversion = [
  body('source_code')
    .trim()
    .isLength({ min: 1, max: 100000 })
    .withMessage('源代码长度必须在1-100000个字符之间'),
  
  body('source_language')
    .isIn(['verilog', 'vhdl', 'systemverilog', 'c', 'cpp'])
    .withMessage('不支持的源语言'),
  
  body('target_language')
    .isIn(['verilog', 'vhdl', 'systemverilog'])
    .withMessage('不支持的目标语言'),
  
  body('conversion_options')
    .optional()
    .isObject()
    .withMessage('转换选项必须是对象'),
  
  handleValidationErrors
];

// 用户偏好验证
const validateUserPreferences = [
  body('theme')
    .optional()
    .isIn(['light', 'dark', 'auto'])
    .withMessage('主题必须是light、dark或auto'),
  
  body('language')
    .optional()
    .isIn(['zh-CN', 'en-US'])
    .withMessage('语言必须是zh-CN或en-US'),
  
  body('editor_settings')
    .optional()
    .isObject()
    .withMessage('编辑器设置必须是对象'),
  
  body('notification_settings')
    .optional()
    .isObject()
    .withMessage('通知设置必须是对象'),
  
  handleValidationErrors
];

// 账户删除验证
const validateAccountDeletion = [
  body('password')
    .notEmpty()
    .withMessage('密码不能为空'),
  
  body('confirmation')
    .equals('DELETE_MY_ACCOUNT')
    .withMessage('确认文本必须是"DELETE_MY_ACCOUNT"'),
  
  handleValidationErrors
];

// 参数验证
const validateUUIDParam = (paramName) => [
  param(paramName)
    .isUUID()
    .withMessage(`${paramName}必须是有效的UUID格式`),
  
  handleValidationErrors
];

// 分页验证
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('页码必须是大于0的整数'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('每页数量必须是1-100之间的整数'),
  
  handleValidationErrors
];

// 搜索验证
const validateSearch = [
  query('q')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('搜索关键词长度必须在1-100个字符之间'),
  
  query('language')
    .optional()
    .isIn(['verilog', 'vhdl', 'systemverilog'])
    .withMessage('不支持的语言筛选'),
  
  handleValidationErrors
];

// 文件重命名验证
const validateFileRename = [
  body('newName')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('新文件名长度必须在1-100个字符之间')
    .matches(/^[a-zA-Z0-9_\-\.]+$/)
    .withMessage('文件名只能包含字母、数字、下划线、连字符和点'),
  
  handleValidationErrors
];

// 文件复制验证
const validateFileCopy = [
  body('newName')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('新文件名长度必须在1-100个字符之间')
    .matches(/^[a-zA-Z0-9_\-\.]+$/)
    .withMessage('文件名只能包含字母、数字、下划线、连字符和点'),
  
  body('targetFolder')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('目标文件夹路径不能超过200个字符')
    .matches(/^[a-zA-Z0-9_\-\/]*$/)
    .withMessage('文件夹路径只能包含字母、数字、下划线、连字符和斜杠'),
  
  handleValidationErrors
];

// 项目克隆验证
const validateProjectClone = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('项目名称长度必须在1-100个字符之间')
    .matches(/^[\u4e00-\u9fa5a-zA-Z0-9_\-\s]+$/)
    .withMessage('项目名称只能包含中文、英文、数字、下划线、连字符和空格'),
  
  handleValidationErrors
];

module.exports = {
  handleValidationErrors,
  validateUserRegistration,
  validateUserLogin,
  validateUserUpdate,
  validatePasswordChange,
  validateProjectCreation,
  validateProjectUpdate,
  validateFileCreation,
  validateFileUpdate,
  validateCompile,
  validateSimulation,
  validateAIChat,
  validateCodeConversion,
  validateUserPreferences,
  validateAccountDeletion,
  validateUUIDParam,
  validatePagination,
  validateSearch,
  validateFileRename,
  validateFileCopy,
  validateProjectClone
};