export default [{
  files: ["frontend/js/**/*.js", "tests/browser/**/*.js"],
  languageOptions: {ecmaVersion: "latest", sourceType: "module", globals: {
    document:"readonly",window:"readonly",fetch:"readonly",AbortSignal:"readonly",
    URL:"readonly",console:"readonly",setInterval:"readonly",clearInterval:"readonly",
    process:"readonly"
  }},
  rules: {"no-undef":"error","no-unreachable":"error","no-duplicate-imports":"error"}
}];
