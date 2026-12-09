module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  settings: { react: { version: '18.2' } },
  plugins: ['react-refresh'],
  rules: {
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
    // Plain JS project without PropTypes.
    'react/prop-types': 'off',
    // react-three-fiber elements take three.js props.
    'react/no-unknown-property': [
      'error',
      { ignore: ['castShadow', 'geometry', 'material', 'material-roughness', 'dispose', 'position', 'rotation', 'scale', 'intensity'] },
    ],
  },
}
