USE cdac_visitor;

SELECT
    d.id AS department_id,
    c.name AS company_name,
    d.name AS department_name
FROM departments d
JOIN companies c ON d.company_id = c.id
ORDER BY c.id, d.id;