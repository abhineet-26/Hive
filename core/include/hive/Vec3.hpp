#pragma once

#include <cmath>

namespace hive {

struct Vec3 {
    double x = 0.0;
    double y = 0.0;
    double z = 0.0;

    Vec3() = default;
    Vec3(double x, double y, double z) : x(x), y(y), z(z) {}

    Vec3 add(const Vec3& other) const {
        return Vec3(x + other.x, y + other.y, z + other.z);
    }

    Vec3 subtract(const Vec3& other) const {
        return Vec3(x - other.x, y - other.y, z - other.z);
    }

    Vec3 scale(double scalar) const {
        return Vec3(x * scalar, y * scalar, z * scalar);
    }

    double dot(const Vec3& other) const {
        return x * other.x + y * other.y + z * other.z;
    }

    Vec3 cross(const Vec3& other) const {
        return Vec3(
            y * other.z - z * other.y,
            z * other.x - x * other.z,
            x * other.y - y * other.x
        );
    }

    double length() const {
        return std::sqrt(dot(*this));
    }

    Vec3 normalize() const {
        double len = length();
        if (len > 0.0) {
            return scale(1.0 / len);
        }
        return *this;
    }

    // Operator overloads for convenience
    Vec3 operator+(const Vec3& other) const { return add(other); }
    Vec3 operator-(const Vec3& other) const { return subtract(other); }
    Vec3 operator*(double scalar) const { return scale(scalar); }
};

inline Vec3 operator*(double scalar, const Vec3& vec) {
    return vec.scale(scalar);
}

} // namespace hive
