UPDATE operations
SET name = 'QUIET SIGNAL'
WHERE lower(replace(replace(trim(name), '’', ''), '''', ''))
  IN ('dont get got', 'dont get got!', 'operation dont get got', 'operation dont get got!');
