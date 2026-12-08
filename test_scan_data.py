import unittest

from build_scan_data import spec_blocks


class SpecBlockTests(unittest.TestCase):
    def test_scan_boundaries_and_acquisition_order(self):
        blocks = spec_blocks("""#S 4 exafsscan
#N 2
#L Energy  I0
#C Scan aborted before the first point
#S 4 ascan
#N 2
#L Sample position  I0
3 0
#C Acquisition resumed
2 -1e-3
2 4
""")
        self.assertEqual(len(blocks), 2)
        self.assertEqual(blocks[0]["rows"], [])
        self.assertEqual(blocks[1]["columns"], ["Sample position", "I0"])
        self.assertEqual(blocks[1]["rows"], [[3, 0], [2, -.001], [2, 4]])

    def test_incomplete_or_ambiguous_tables_fail(self):
        for row in ["7", "7 8 9", "7 NaN", "7 text"]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                spec_blocks("#S 1 test\n#N 2\n#L E  I0\n" + row)
        with self.assertRaises(ValueError):
            spec_blocks("#S 1 test\n#N 2\n#L I0  I0\n7 8")


if __name__ == "__main__":
    unittest.main()
