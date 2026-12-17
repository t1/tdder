package com.example;

import java.util.List;

/**
 * Repository for user data access.
 */
public interface UserRepository {

    List<User> findAll();

    User findByName(String name);
}
