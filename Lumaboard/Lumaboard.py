import pygame
import sys
import os
import threading
from datetime import datetime

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None

# Initialize Pygame and Font Engine
pygame.init()
pygame.font.init()
MAIN_FONT = pygame.font.SysFont("Courier", 14, bold=True)
UI_FONT = pygame.font.SysFont("Arial", 12, bold=True)

# --- Configuration & Fixed Grid Setup ---
GRID_ROWS = 96
GRID_COLS = 96
GRID_SPACING = 8
GRID_RADIUS = 4

BOARD_WIDTH = GRID_COLS * GRID_SPACING
TERMINAL_WIDTH = 180
CONTROL_HEIGHT = 90
board_height = GRID_ROWS * GRID_SPACING
SCREEN_WIDTH = BOARD_WIDTH + TERMINAL_WIDTH
SCREEN_HEIGHT = board_height + CONTROL_HEIGHT

# Traditional Lite-Brite Colors Mapping
COLORS = {
    "Red": (255, 0, 50),
    "Blue": (0, 120, 255),
    "Green": (0, 255, 100),
    "Yellow": (255, 230, 0),
    "Pink": (255, 80, 180),
    "Orange": (255, 130, 0),
    "White": (255, 255, 255)
}
COLOR_KEYS = list(COLORS.keys())

# Set Up Window
screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT))
pygame.display.set_caption("SunCoast Lite-Brite Studio")
clock = pygame.time.Clock()

# --- State Management ---
grid = []
generated_code_lines = []

# Brush Modifiers
current_color_name = "Red"
is_blinking_mode = False
is_halo_mode = False

# Global Blink Timer
blink_visible = True
LAST_BLINK_TOGGLE = pygame.time.get_ticks()
BLINK_INTERVAL = 350

# --- Safe Export Settings ---
EXPORTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "exports")
os.makedirs(EXPORTS_DIR, exist_ok=True)

GIF_CAPTURE_DURATION_MS = 3000
GIF_CAPTURE_FPS = 15
GIF_CAPTURE_FRAME_DELAY_MS = int(1000 / GIF_CAPTURE_FPS)

gif_capture_active = False
gif_capture_start_ms = 0
gif_capture_last_frame_ms = 0
gif_capture_frames = []
gif_export_thread = None


def init_grid():
    """Resets the fixed workspace board layout."""
    global grid
    grid = [[None for _ in range(GRID_COLS)] for _ in range(GRID_ROWS)]
    refresh_generated_code()


def refresh_generated_code():
    """Regenerates the source text script tracing active nodes."""
    global generated_code_lines
    lines = [
        f"# --- SunCoast Design ({GRID_ROWS}x{GRID_COLS}) ---",
        "lite_brite_design = {"
    ]
    for r in range(GRID_ROWS):
        for c in range(GRID_COLS):
            peg = grid[r][c]
            if peg:
                lines.append(f"    ({r}, {c}): ('{peg['name']}', Blink={peg['blink']}, Halo={peg['halo']}),")
    lines.append("}")
    generated_code_lines = lines


def draw_board_scene(target_surface, blink_override=None):
    target_surface.fill((10, 10, 14))
    for row in range(GRID_ROWS):
        for col in range(GRID_COLS):
            center_x = col * GRID_SPACING + (GRID_SPACING // 2)
            center_y = row * GRID_SPACING + (GRID_SPACING // 2)
            peg = grid[row][col]

            if peg is None:
                pygame.draw.circle(target_surface, (22, 22, 30), (center_x, center_y), 2)
            else:
                visible = blink_visible if blink_override is None else blink_override
                if peg['blink'] and not visible:
                    pygame.draw.circle(target_surface, (22, 22, 30), (center_x, center_y), 2)
                    continue

                rgb = peg['rgb']
                for layer in range(3, 0, -1):
                    glow_radius = GRID_RADIUS + (layer * 5)
                    glow_surf = pygame.Surface((glow_radius * 2, glow_radius * 2), pygame.SRCALPHA)
                    alpha_intensity = 55 // layer
                    pygame.draw.circle(glow_surf, (rgb[0], rgb[1], rgb[2], alpha_intensity), (glow_radius, glow_radius), glow_radius)
                    target_surface.blit(glow_surf, (center_x - glow_radius, center_y - glow_radius))

                if peg['halo']:
                    pygame.draw.circle(target_surface, rgb, (center_x, center_y), GRID_RADIUS + 5, 1)

                pygame.draw.circle(target_surface, rgb, (center_x, center_y), GRID_RADIUS)
                pygame.draw.circle(target_surface, (255, 255, 255), (center_x, center_y), GRID_RADIUS // 2 + 1)


def get_auto_export_path(prefix, extension):
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{prefix}_{stamp}.{extension.lower()}"
    return os.path.join(EXPORTS_DIR, filename)


def save_board_as_jpg():
    if not Image:
        print("Pillow is required to save JPGs. Please install it with: pip install pillow")
        return

    save_path = get_auto_export_path("lite_brite_design", "jpg")
    snapshot = pygame.Surface((BOARD_WIDTH, board_height))
    draw_board_scene(snapshot)
    pygame.image.save(snapshot, save_path)
    print(f"Saved JPG: {save_path}")


def _write_gif_in_background(frames, save_path):
    if Image is None:
        print("Pillow is required to save GIFs. Please install it with: pip install pillow")
        return

    try:
        frames[0].save(
            save_path,
            save_all=True,
            append_images=frames[1:],
            duration=GIF_CAPTURE_FRAME_DELAY_MS,
            loop=0,
            optimize=False,
        )
        print(f"Saved GIF: {save_path}")
    except Exception as exc:  # pragma: no cover
        print(f"GIF export failed: {exc}")


def capture_gif_frame():
    global gif_capture_frames

    if Image is None:
        return

    frame_surface = pygame.Surface((BOARD_WIDTH, board_height))
    draw_board_scene(frame_surface)
    pixels = pygame.image.tostring(frame_surface, "RGB")
    frame_image = Image.frombytes("RGB", frame_surface.get_size(), pixels)
    gif_capture_frames.append(frame_image)


def start_gif_capture():
    global gif_capture_active, gif_capture_start_ms, gif_capture_last_frame_ms, gif_capture_frames, gif_export_thread

    if gif_capture_active:
        return

    gif_capture_active = True
    gif_capture_start_ms = pygame.time.get_ticks()
    gif_capture_last_frame_ms = gif_capture_start_ms
    gif_capture_frames = []
    gif_export_thread = None
    print("Recording GIF for 3 seconds...")


def finalize_gif_capture():
    global gif_capture_active, gif_capture_frames, gif_export_thread

    if not gif_capture_active or not gif_capture_frames:
        return

    gif_capture_active = False
    save_path = get_auto_export_path("lite_brite_animation", "gif")
    frames = gif_capture_frames[:]
    gif_capture_frames = []

    gif_export_thread = threading.Thread(
        target=_write_gif_in_background,
        args=(frames, save_path),
        daemon=True,
    )
    gif_export_thread.start()


def save_board_as_gif():
    start_gif_capture()


# Initial Layout Load
init_grid()

color_buttons = [pygame.Rect(15 + (i * 60), SCREEN_HEIGHT - 75, 45, 25) for i in range(len(COLOR_KEYS))]
blink_btn_rect = pygame.Rect(440, SCREEN_HEIGHT - 75, 50, 25)
halo_btn_rect = pygame.Rect(495, SCREEN_HEIGHT - 75, 50, 25)
erase_btn_rect = pygame.Rect(440, SCREEN_HEIGHT - 35, 105, 25)
save_jpg_btn_rect = pygame.Rect(555, SCREEN_HEIGHT - 35, 105, 25)
save_gif_btn_rect = pygame.Rect(666, SCREEN_HEIGHT - 35, 105, 25)

running = True
while running:
    current_time = pygame.time.get_ticks()
    cfg = {"rows": GRID_ROWS, "cols": GRID_COLS, "spacing": GRID_SPACING, "radius": GRID_RADIUS}

    if current_time - LAST_BLINK_TOGGLE > BLINK_INTERVAL:
        blink_visible = not blink_visible
        LAST_BLINK_TOGGLE = current_time

    if gif_capture_active:
        if current_time - gif_capture_last_frame_ms >= GIF_CAPTURE_FRAME_DELAY_MS:
            capture_gif_frame()
            gif_capture_last_frame_ms = current_time

        if current_time - gif_capture_start_ms >= GIF_CAPTURE_DURATION_MS:
            finalize_gif_capture()

    mouse_x, mouse_y = pygame.mouse.get_pos()

    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False

        elif event.type == pygame.MOUSEBUTTONDOWN:
            if mouse_y < board_height and mouse_x < BOARD_WIDTH:
                col = mouse_x // cfg["spacing"]
                row = mouse_y // cfg["spacing"]

                if 0 <= row < cfg["rows"] and 0 <= col < cfg["cols"]:
                    if event.button == 1:
                        grid[row][col] = {
                            'name': current_color_name,
                            'rgb': COLORS[current_color_name],
                            'blink': is_blinking_mode,
                            'halo': is_halo_mode
                        }
                    elif event.button == 3:
                        grid[row][col] = None
                    refresh_generated_code()

            elif mouse_y >= board_height:
                for idx, rect in enumerate(color_buttons):
                    if rect.collidepoint(mouse_x, mouse_y):
                        current_color_name = COLOR_KEYS[idx]

                if blink_btn_rect.collidepoint(mouse_x, mouse_y):
                    is_blinking_mode = not is_blinking_mode
                elif halo_btn_rect.collidepoint(mouse_x, mouse_y):
                    is_halo_mode = not is_halo_mode
                elif erase_btn_rect.collidepoint(mouse_x, mouse_y):
                    init_grid()
                elif save_jpg_btn_rect.collidepoint(mouse_x, mouse_y):
                    save_board_as_jpg()
                elif save_gif_btn_rect.collidepoint(mouse_x, mouse_y):
                    save_board_as_gif()

    screen.fill((10, 10, 14))

    board_surface = pygame.Surface((BOARD_WIDTH, board_height))
    draw_board_scene(board_surface)
    screen.blit(board_surface, (0, 0))

    terminal_rect = pygame.Rect(BOARD_WIDTH, 0, TERMINAL_WIDTH, SCREEN_HEIGHT)
    pygame.draw.rect(screen, (16, 16, 22), terminal_rect)
    pygame.draw.line(screen, (35, 35, 45), (BOARD_WIDTH, 0), (BOARD_WIDTH, SCREEN_HEIGHT), 2)

    pygame.draw.line(screen, (35, 35, 45), (0, board_height), (BOARD_WIDTH, board_height), 2)

    for idx, rect in enumerate(color_buttons):
        name = COLOR_KEYS[idx]
        pygame.draw.rect(screen, COLORS[name], rect, border_radius=4)
        if name == current_color_name:
            pygame.draw.rect(screen, (255, 255, 255), rect, 2, border_radius=4)
        screen.blit(UI_FONT.render(name, True, (180, 180, 190)), (rect.x, rect.y - 14))

    blk_bg = (0, 180, 100) if is_blinking_mode else (45, 45, 55)
    pygame.draw.rect(screen, blk_bg, blink_btn_rect, border_radius=4)
    screen.blit(UI_FONT.render("Blink", True, (255, 255, 255)), (blink_btn_rect.x + 10, blink_btn_rect.y + 5))

    halo_bg = (0, 130, 230) if is_halo_mode else (45, 45, 55)
    pygame.draw.rect(screen, halo_bg, halo_btn_rect, border_radius=4)
    screen.blit(UI_FONT.render("Circle", True, (255, 255, 255)), (halo_btn_rect.x + 9, halo_btn_rect.y + 5))

    pygame.draw.rect(screen, (150, 40, 40), erase_btn_rect, border_radius=4)
    screen.blit(UI_FONT.render("ERASE ALL", True, (255, 255, 255)), (erase_btn_rect.x + 22, erase_btn_rect.y + 5))

    pygame.draw.rect(screen, (100, 60, 180), save_jpg_btn_rect, border_radius=4)
    screen.blit(UI_FONT.render("SAVE JPG", True, (255, 255, 255)), (save_jpg_btn_rect.x + 18, save_jpg_btn_rect.y + 5))

    pygame.draw.rect(screen, (200, 110, 40), save_gif_btn_rect, border_radius=4)
    screen.blit(UI_FONT.render("SAVE GIF", True, (255, 255, 255)), (save_gif_btn_rect.x + 18, save_gif_btn_rect.y + 5))

    pygame.display.flip()
    clock.tick(60)

pygame.quit()
sys.exit()
