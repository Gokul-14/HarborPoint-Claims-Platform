package com.harborpoint.backend.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class HealthController {

    private final JdbcTemplate jdbcTemplate;

    public HealthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/")
    public Map<String, String> home() {
        return Map.of("message", "HarborPoint Spring Boot API is running");
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        String database = jdbcTemplate.queryForObject(
            "SELECT current_database()", String.class
        );

        return Map.of(
            "status", "healthy",
            "database", database
        );
    }
}
