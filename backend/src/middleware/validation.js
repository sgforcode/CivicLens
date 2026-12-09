const { isStandardCategory, normalizeIssueText, statuses } = require("../models/issue_model");

function isId(value) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647;
}

const validateId = (req, res, next) => {
  if (!isId(req.params.id)) {
    res.status(400).json({ message: "ID must be a positive integer" });
    return;
  }
  next();
};

function isStatus(value) {
  return statuses.some(status => status === value);
}

function textField(limit, normalize = value => value.trim()) {
  return value => {
    if (typeof value !== "string" || value.includes("\0")) {
      return false;
    }
    const text = normalize(value);
    return text.length > 0 && Array.from(text).length <= limit;
  };
}

const email = value =>
  typeof value === "string" && value.length <= 100 &&
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value.trim());

const password = value => typeof value === "string" && value.length > 0;
const newPassword = value =>
  typeof value === "string" && value.length >= 8 && Buffer.byteLength(value, "utf8") <= 72;
const registrationPassword = value =>
  typeof value === "string" && value.length >= 8 && value.length <= 72 && !/[^A-Za-z0-9]/.test(value);

function validateBody(rules, required, requireFields = false) {
  return (req, res, next) => {
    const body = req.body;
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({ message: "A JSON object is required" });
      return;
    }
    const entries = Object.entries(body);
    if ((requireFields && entries.length === 0) || required.some(field => !Object.hasOwn(body, field))) {
      res.status(400).json({ message: "Required fields are missing" });
      return;
    }
    for (const [key, value] of entries) {
      if (!Object.hasOwn(rules, key) || !rules[key](value)) {
        res.status(400).json({ message: `Invalid or unsupported field: ${key}` });
        return;
      }
    }
    next();
  };
}

const category = textField(255, normalizeIssueText);
const issueFields = {
  title: textField(50),
  description: textField(100),
  category: (value) => value === null || category(value),
};

const validateRegister = validateBody({ fullname: textField(100), email, password: registrationPassword }, ["fullname", "email", "password"]);
const validateLogin = validateBody({ email, password }, ["email", "password"]);
const validatePasswordChange = validateBody({ email, currentPassword: password, newPassword }, ["currentPassword", "newPassword"]);
const validateIssueCreate = validateBody({
  ...issueFields,
  category: value => issueFields.category(value) && isStandardCategory(value),
}, ["title", "description"]);
const validateIssueEdit = validateBody(issueFields, [], true);
const issueSorts = ["newest", "oldest", "most_voted"];
const accountRoles = ["viewer", "editor", "admin"];
const timestamp = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
};
const validateAdminIssueBody = validateBody({
  ...issueFields,
  status: isStatus,
  expectedUpdatedAt: timestamp,
}, [], true);
const validateAdminIssueEdit = (req, res, next) => {
  validateAdminIssueBody(req, res, () => {
    if (!Object.keys(req.body).some(field => field !== "expectedUpdatedAt")) {
      res.status(400).json({ message: "At least one issue field is required" });
      return;
    }
    next();
  });
};

const listOptions = {
  search: textField(100),
  page: isId,
  limit: value => isId(value) && Number(value) <= 100,
  includeTotals: value => value === "true" || value === "false",
};
const validateListQuery = rules => (req, res, next) => {
  for (const [key, value] of Object.entries(req.query)) {
    if (!Object.hasOwn(rules, key) || !rules[key](value)) {
      res.status(400).json({ message: `Invalid or unsupported filter: ${key}` });
      return;
    }
  }
  next();
};
const validateAdminIssueList = validateListQuery({
  ...listOptions, status: isStatus, category, sort: value => issueSorts.includes(value),
});
const validateAdminUserList = validateListQuery({
  ...listOptions,
  role: value => accountRoles.includes(value),
  sort: value => ["name_asc", "name_desc", "newest", "oldest"].includes(value),
});
const validateStatus = validateBody({ status: isStatus }, ["status"]);
const validateEmptyObject = validateBody({}, []);

const validateNoFields = (req, res, next) => {
  if (req.body === undefined) {
    next();
    return;
  }
  validateEmptyObject(req, res, next);
};

const validateIssueFilters = validateListQuery({
  ...listOptions, scope: value => value === "mine", category, status: isStatus, sort: value => issueSorts.includes(value),
});

const rejectQuery = (req, res, next) => {
  if (Object.keys(req.query).length > 0) {
    res.status(400).json({ message: "Query parameters are unsupported for this operation" });
    return;
  }
  next();
};

module.exports = {
  isId,
  validateId,
  isStatus,
  validateRegister,
  validateLogin,
  validatePasswordChange,
  validateIssueCreate,
  validateIssueEdit,
  validateAdminIssueEdit,
  validateAdminIssueList,
  validateAdminUserList,
  validateStatus,
  validateNoFields,
  validateIssueFilters,
  rejectQuery,
};
