"""Portable v1 personal colour themes."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator, model_validator


Colour = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
TokenColour = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$")]
ThemeName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
ThemeToken = Literal[
    "p0", "p1", "p2", "p3", "p4", "p5", "brand-600", "accent-1-600", "accent-2-600",
    "accent-3-600", "neutral-50", "neutral-600", "warning-600", "error-600", "success-600",
    "brand-primary-blush", "default-font", "subtext-color", "neutral-border", "focus-border",
    "black", "default-background", "page-background", "brand-secondary", "brand-secondary-blush",
    "accent-3-primary-blush", "accent-2-primary-blush", "accent-1-primary-blush", "white",
    "default-shadow", "scrollbar-thumb", "timeline-icon",
]


class ThemeDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    preset: Literal["Intercept", "Iris", "Tide", "Film Noir"]
    seed: Colour
    accent: Colour
    surface: Colour
    light: dict[ThemeToken, TokenColour]
    dark: dict[ThemeToken, TokenColour]

    @field_validator("light", "dark")
    @classmethod
    def check_opacity(cls, values):
        for token, colour in values.items():
            if len(colour) == 9 and not token.endswith("-blush"):
                raise ValueError(f"{token} requires an opaque colour")
        return values


class PersonalThemeDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Literal[1]
    method: Literal["guided", "tokens", "simple"]
    draft: ThemeDraft

    @model_validator(mode="after")
    def check_simple_palette(self):
        if self.method == "simple" and (self.draft.light or self.draft.dark):
            raise ValueError("The simple palette cannot have token overrides")
        return self


class NamedTheme(BaseModel):
    name: ThemeName
    document: PersonalThemeDocument
