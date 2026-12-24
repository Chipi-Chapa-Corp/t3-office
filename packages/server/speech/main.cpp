#include "giga_edge/lib/data_reader/data_reader.h"
#include "giga_edge/modules/tts/interpreter/backends/vits/text/english.h"
#include "giga_edge/modules/tts/interpreter/backends/vits/text/latin.h"
#include "giga_edge/modules/tts/interpreter/backends/vits/text/morph_dict.h"
#include "giga_edge/modules/tts/interpreter/backends/vits/text/normalizer.h"
#include "giga_edge/modules/tts/interpreter/backends/vits/text/stress.h"
#include "giga_edge/modules/tts/interpreter/backends/vits/utf8.h"

#include <json/json.h>
#include <onnxruntime_cxx_api.h>

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <deque>
#include <fstream>
#include <iostream>
#include <memory>
#include <mutex>
#include <optional>
#include <random>
#include <string>
#include <string_view>
#include <thread>
#include <utility>
#include <vector>

namespace vits = giga_edge::vits;

constexpr int64_t kSampleRate = 44100;
constexpr int64_t kSamplesPerFrame = 3072;
constexpr int64_t kLatentChannels = 144;
constexpr int64_t kVocoderContextFrames = 20;
constexpr int64_t kFirstChunkFrames = 4;
constexpr int64_t kChunkFrames = 16;
constexpr float kSpeed = 1.05F;
constexpr unsigned kSeed = 1234;
constexpr int kThreads = 2;
constexpr int kFinalPauseMs = 500;

class TextPreparation {
public:
  explicit TextPreparation(const std::string& directory)
      : reader_(giga_edge::CreateMemoryMappedDirectoryDataReader(directory)),
        stresser_({}, ".", reader_),
        english_(vits::EnglishReader::Open(*reader_, "./english.dict", false)),
        normalizer_(
          *reader_,
          ".",
          {},
          [this](std::string_view word) {
            auto reading = english_->Read(word);
            return reading.empty() ? vits::Transliterate(word) : reading;
          },
          [this](std::string_view word) { return stresser_.KnowsWord(word); },
          vits::LoadMorphWordInfo(*reader_, ".", false)
        ) {}

  std::vector<vits::NormalizedSentence> Sentences(const std::string& text) {
    auto sentences = normalizer_.Normalize(text);
    for (auto& sentence : sentences) {
      std::string stressed;
      for (const auto& item : stresser_.Stress(sentence.text)) {
        const bool lone_syllable = item.source == vits::StressSource::ONE_VOWEL && (stressed.empty() || stressed.back() != '-');
        if (!item.is_word) {
          stressed += item.written;
        } else {
          stressed += lone_syllable || item.stressed.empty() ? item.text : item.stressed;
        }
      }
      sentence.text = stressed;
    }
    return sentences;
  }

private:
  giga_edge::IDataReaderPtr reader_;
  vits::Stresser stresser_;
  std::unique_ptr<vits::EnglishReader> english_;
  vits::TextNormalizer normalizer_;
};

template<typename T>
Ort::Value Tensor(std::vector<T>& values, const std::vector<int64_t>& shape) {
  static const auto memory = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
  return Ort::Value::CreateTensor<T>(memory, values.data(), values.size(), shape.data(), shape.size());
}

std::vector<float> ReadStyle(const std::string& path, size_t size) {
  std::vector<float> values(size);
  std::ifstream file(path, std::ios::binary);
  file.exceptions(std::ios::failbit);
  file.seekg(-static_cast<std::streamoff>(size * sizeof(float)), std::ios::end);
  file.read(reinterpret_cast<char*>(values.data()), static_cast<std::streamsize>(size * sizeof(float)));
  return values;
}

std::vector<int64_t> ReadSymbols(const std::string& path) {
  Json::Value table;
  std::ifstream(path) >> table;
  std::vector<int64_t> symbols;
  for (const auto& id : table) {
    symbols.push_back(id.asInt64());
  }
  return symbols;
}

class Voice {
public:
  Voice(const std::string& directory, const std::string& name)
      : symbols_(ReadSymbols(directory + "/unicode_indexer.json")),
        style_(ReadStyle(directory + "/styles/" + name + "/style_ttl.npy", 50 * 256)),
        duration_style_(ReadStyle(directory + "/styles/" + name + "/style_dp.npy", 8 * 16)),
        text_encoder_(Open(directory + "/models/text_encoder.onnx")),
        duration_predictor_(Open(directory + "/models/duration_predictor.onnx")),
        sampler_(Open(directory + "/models/sampler_distilled_cfg3_8step.onnx")),
        vocoder_(Open(directory + "/models/vocoder.onnx")) {}

  template<typename Write>
  void Say(const std::string& stressed, Write write) {
    auto text = Encode("<ru>" + stressed + "</ru>");
    auto plain = text;
    plain.erase(std::remove(plain.begin(), plain.end(), symbols_['+']), plain.end());
    const auto length = static_cast<int64_t>(text.size());
    const auto plain_length = static_cast<int64_t>(plain.size());
    std::vector<float> text_mask(text.size(), 1.0F);
    std::vector<float> plain_mask(plain.size(), 1.0F);

    const auto duration = Run(
      duration_predictor_,
      {"text_ids", "style_dp", "text_mask"},
      Tensor(plain, {1, plain_length}),
      Tensor(duration_style_, {1, 8, 16}),
      Tensor(plain_mask, {1, 1, plain_length})
    );
    const auto samples = std::lround(duration.GetTensorData<float>()[0] / kSpeed * kSampleRate);
    const auto frames = (samples + kSamplesPerFrame - 1) / kSamplesPerFrame;

    std::mt19937 random(kSeed);
    std::normal_distribution<float> normal;
    std::vector<float> noise(static_cast<size_t>(kLatentChannels * frames));
    std::generate(noise.begin(), noise.end(), [&] { return normal(random); });
    std::vector<float> latent_mask(static_cast<size_t>(frames), 1.0F);
    std::vector<float> guidance{3.0F};
    const auto latent = Run(
      sampler_,
      {"initial_latent", "text_emb", "style_ttl", "latent_mask", "text_mask", "guidance"},
      Tensor(noise, {1, kLatentChannels, frames}),
      Run(
        text_encoder_,
        {"text_ids", "style_ttl", "text_mask"},
        Tensor(text, {1, length}),
        Tensor(style_, {1, 50, 256}),
        Tensor(text_mask, {1, 1, length})
      ),
      Tensor(style_, {1, 50, 256}),
      Tensor(latent_mask, {1, 1, frames}),
      Tensor(text_mask, {1, 1, length}),
      Tensor(guidance, {1})
    );

    for (int64_t begin = 0, end = 0; begin < frames; begin = end) {
      end = std::min(begin + (begin == 0 ? kFirstChunkFrames : kChunkFrames), frames);
      const auto context = std::max(begin - kVocoderContextFrames, int64_t{0});
      const auto sound = Run(vocoder_, {"latent"}, Frames(latent, frames, context, end));
      write(
        sound.GetTensorData<float>() + (begin - context) * kSamplesPerFrame,
        std::min(end * kSamplesPerFrame, static_cast<int64_t>(samples)) - begin * kSamplesPerFrame
      );
    }
  }

private:
  Ort::Session Open(const std::string& path) {
    Ort::SessionOptions options;
    options.SetIntraOpNumThreads(kThreads);
    return Ort::Session(environment_, path.c_str(), options);
  }

  std::vector<int64_t> Encode(const std::string& text) const {
    std::vector<int64_t> ids;
    const auto add = [&](char32_t symbol) {
      if (symbols_[symbol] >= 0) {
        ids.push_back(symbols_[symbol]);
      }
    };
    for (size_t position = 0; position < text.size();) {
      const auto [symbol, size] = vits::DecodeUtf8(text, position);
      position += size;
      if (symbol == U'ё') {
        add(U'е');
        add(U'\u0308');
      } else if (symbol == U'й') {
        add(U'и');
        add(U'\u0306');
      } else {
        add(symbol);
      }
    }
    return ids;
  }

  template<typename... Inputs>
  static Ort::Value Run(Ort::Session& session, std::array<const char*, sizeof...(Inputs)> names, Inputs&&... inputs) {
    const std::array<Ort::Value, sizeof...(Inputs)> values{std::move(inputs)...};
    Ort::AllocatorWithDefaultOptions allocator;
    const auto output = session.GetOutputNameAllocated(0, allocator);
    const char* output_name = output.get();
    return std::move(session.Run({}, names.data(), values.data(), values.size(), &output_name, 1).front());
  }

  static Ort::Value Frames(const Ort::Value& latent, int64_t frames, int64_t begin, int64_t end) {
    Ort::AllocatorWithDefaultOptions allocator;
    const std::array<int64_t, 3> shape{1, kLatentChannels, end - begin};
    auto part = Ort::Value::CreateTensor<float>(allocator, shape.data(), shape.size());
    for (int64_t channel = 0; channel < kLatentChannels; ++channel) {
      const auto* row = latent.GetTensorData<float>() + channel * frames;
      std::copy(row + begin, row + end, part.GetTensorMutableData<float>() + channel * (end - begin));
    }
    return part;
  }

  Ort::Env environment_;
  std::vector<int64_t> symbols_;
  std::vector<float> style_;
  std::vector<float> duration_style_;
  Ort::Session text_encoder_;
  Ort::Session duration_predictor_;
  Ort::Session sampler_;
  Ort::Session vocoder_;
};

struct Request {
  uint32_t id = 0;
  std::string text;
};

class Inbox {
public:
  void ReadAll(std::istream& input) {
    std::string line;
    while (std::getline(input, line)) {
      const auto tab = line.find('\t');
      const auto id = static_cast<uint32_t>(std::stoul(line.substr(0, tab)));
      const std::lock_guard lock(mutex_);
      if (tab == std::string::npos) {
        Cancel(id);
      } else {
        waiting_.push_back({id, line.substr(tab + 1)});
      }
      changed_.notify_one();
    }
    const std::lock_guard lock(mutex_);
    closed_ = true;
    changed_.notify_one();
  }

  std::optional<Request> Next() {
    std::unique_lock lock(mutex_);
    changed_.wait(lock, [this] { return closed_ || !waiting_.empty(); });
    if (waiting_.empty()) {
      return std::nullopt;
    }
    auto request = std::move(waiting_.front());
    waiting_.pop_front();
    current_ = request.id;
    cancelled_ = false;
    return request;
  }

  bool IsCancelled() const {
    return cancelled_;
  }

private:
  void Cancel(uint32_t id) {
    cancelled_ = cancelled_ || id == current_;
    waiting_.erase(
      std::remove_if(waiting_.begin(), waiting_.end(), [id](const Request& request) { return request.id == id; }),
      waiting_.end()
    );
  }

  std::mutex mutex_;
  std::condition_variable changed_;
  std::deque<Request> waiting_;
  uint32_t current_ = 0;
  std::atomic<bool> cancelled_{false};
  bool closed_ = false;
};

void WriteFrame(uint32_t id, const std::vector<int16_t>& pcm16) {
  const std::array<uint32_t, 2> header{id, static_cast<uint32_t>(pcm16.size() * sizeof(int16_t))};
  std::fwrite(header.data(), sizeof(uint32_t), header.size(), stdout);
  std::fwrite(pcm16.data(), sizeof(int16_t), pcm16.size(), stdout);
  std::fflush(stdout);
}

std::vector<int16_t> Pcm16(const float* samples, int64_t count) {
  std::vector<int16_t> pcm16(static_cast<size_t>(count));
  std::transform(samples, samples + count, pcm16.begin(), [](float sample) {
    return static_cast<int16_t>(std::lround(std::clamp(sample, -1.0F, 1.0F) * 32767.0F));
  });
  return pcm16;
}

int main(int argc, char** argv) {
  if (argc != 4) {
    std::cerr << "usage: office-speech <text directory> <voice directory> <voice>\n"
                 "stdin: <id> TAB <text> speaks, <id> cancels\n"
                 "stdout: <uint32 id> <uint32 bytes> <PCM16 mono 44100 Hz>, 0 bytes end the speech\n";
    return 2;
  }
  TextPreparation preparation(argv[1]);
  Voice voice(argv[2], argv[3]);
  Inbox inbox;
  std::thread reader([&inbox] { inbox.ReadAll(std::cin); });

  while (const auto request = inbox.Next()) {
    for (const auto& sentence : preparation.Sentences(request->text)) {
      if (inbox.IsCancelled()) {
        break;
      }
      voice.Say(sentence.text, [&request](const float* samples, int64_t count) {
        if (count > 0) {
          WriteFrame(request->id, Pcm16(samples, count));
        }
      });
      const auto pause_ms = sentence.pause_after_ms > 0 ? sentence.pause_after_ms : kFinalPauseMs;
      WriteFrame(request->id, std::vector<int16_t>(static_cast<size_t>(pause_ms * kSampleRate / 1000)));
    }
    WriteFrame(request->id, {});
  }
  reader.join();
}
