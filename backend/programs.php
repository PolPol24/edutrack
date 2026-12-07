<?php
declare(strict_types=1);

function catalog_programs(PDO $pdo): array
{
    return $pdo->query('SELECT program_id, program_name, program_code FROM programs ORDER BY program_code')->fetchAll();
}
