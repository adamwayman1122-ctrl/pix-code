INSERT IGNORE INTO `jobs` (`name`, `label`) VALUES ('rabbanut', 'רבנות');
INSERT IGNORE INTO `job_grades` (`job_name`, `grade`, `name`, `label`, `salary`, `skin_male`, `skin_female`) VALUES
  ('rabbanut', 0, 'trainee',   'משגיח מתלמד', 400,  '{}', '{}'),
  ('rabbanut', 1, 'mashgiach', 'משגיח כשרות', 600,  '{}', '{}'),
  ('rabbanut', 2, 'rabbi',     'רב',          800,  '{}', '{}'),
  ('rabbanut', 3, 'boss',      'רב ראשי',     1200, '{}', '{}');

INSERT IGNORE INTO `jobs` (`name`, `label`) VALUES ('shochet', 'שוחט');
INSERT IGNORE INTO `job_grades` (`job_name`, `grade`, `name`, `label`, `salary`, `skin_male`, `skin_female`) VALUES
  ('shochet', 0, 'shochet', 'שוחט', 300, '{}', '{}');
