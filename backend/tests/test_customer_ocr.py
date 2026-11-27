

import pytest

from app.services.customer_ocr_service import (
    extract_pan_printed_name,
)


def test_extract_pan_printed_name():
    ocr_text = """
    INCOME TAX DEPARTMENT
    PERMANENT ACCOUNT NUMBER
    Name
    GOKUL R
    Father Name
    RAJENDRAN
    """

    result = extract_pan_printed_name(ocr_text)

    assert result is not None
    assert "GOKUL" in result.upper()


def test_extract_pan_printed_name_ignores_father_name():
    ocr_text = """
    INCOME TAX DEPARTMENT
    PERMANENT ACCOUNT NUMBER
    Name
    GOKUL R
    Father Name
    RAJENDRAN
    """

    result = extract_pan_printed_name(ocr_text)

    assert result is not None
    assert "GOKUL" in result.upper()
    assert "RAJENDRAN" not in result.upper()


def test_extract_pan_printed_name_empty_text():
    result = extract_pan_printed_name("")

    assert result is None

