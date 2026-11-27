package com.harborpoint.backend.service;

import org.bouncycastle.crypto.generators.SCrypt;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

@Service
public class PasswordService {

    public boolean verify(String password, String storedHash) {
        try {
            String[] parts = storedHash.split("\\$", -1);

            if (parts.length != 3) {
                return false;
            }

            String method = parts[0];
            String salt = parts[1];
            String expectedHash = parts[2];

            if (!method.equals("scrypt:32768:8:1")) {
                return false;
            }

            byte[] actual = SCrypt.generate(
                password.getBytes(StandardCharsets.UTF_8),
                salt.getBytes(StandardCharsets.UTF_8),
                32768,
                8,
                1,
                expectedHash.length() / 2
            );

            byte[] expected = HexFormat.of().parseHex(expectedHash);

            return MessageDigest.isEqual(actual, expected);

        } catch (Exception exception) {
            return false;
        }
    }
}
