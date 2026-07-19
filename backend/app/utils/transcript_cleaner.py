import re


class TranscriptCleaner:
    @staticmethod
    def clean(text: str) -> str:
        """
        Clean transcript text.
        """

        # Replace newlines with spaces
        text = text.replace("\n", " ")

        # Remove multiple spaces
        text = re.sub(r"\s+", " ", text)

        # Remove music symbols
        text = text.replace("♪", "")

        # Remove text inside square brackets
        text = re.sub(r"\[.*?\]", "", text)

        # Remove leading/trailing spaces
        text = text.strip()

        return text