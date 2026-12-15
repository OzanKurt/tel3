<?php

use OzanKurt\Tel3\PhoneNumber;

if (! function_exists('phone')) {
    /** @param  string|array<int, string>|null  $country */
    function phone(?string $number, string|array|null $country = null): PhoneNumber
    {
        return PhoneNumber::of($number, $country);
    }
}
